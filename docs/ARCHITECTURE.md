# Architecture

How Pica works today. What comes next is in [ROADMAP.md](ROADMAP.md), the rules for changing code in [AGENTS.md](../AGENTS.md), setup and scripts in [CONTRIBUTING.md](../CONTRIBUTING.md).

## Principles

- **Private:** one installation serves one household. Nothing is listed by search engines, and there is no usage tracking.
- **Nothing private in the repo:** it is public. Figures, names, notes and settings belong in the installation's database, originals in the family's own storage.
- **Pica checks, Claude reads:** a reading is never trusted; it is compared with the document it came from.
- **Anyone can host it:** nothing in the code names one installation. What differs is an environment variable or a setting in the app.

## Stack

| Part | Choice |
|---|---|
| App | Next.js (App Router), React, TypeScript strict, Tailwind CSS |
| Hosting | Vercel, functions in Frankfurt (`fra1`) |
| Database | Postgres on Neon (Frankfurt), Drizzle |
| Sign-in | Passkeys with SimpleWebAuthn |
| Import | MCP (`mcp-handler`), PDF text with pdf.js |
| Tests | Vitest and an in-memory Postgres (PGlite), Playwright with axe |
| Releases | release-please, deployed from GitHub Actions |

Tooling and page frame come from [Gipfelfenster](https://github.com/weiligao/gipfelfenster).

## Code layers

- **`src/lib/`:** pure logic that runs anywhere, importing only `src/lib/`.
- **`src/server/`:** server only: database (`db/`), sign-in (`auth/`), accounts (`accounts.ts`) and import (`import/`).
- **`src/app/`:** routes, pages and components.

`npm run lint:architecture` enforces the imports.

## Languages

All pages are in `src/app/[lang]/`. German has no language in its address; `next.config.ts` rewrites it. To add a language, write its dictionary next to `src/lib/i18n/de.ts`, and add it to `src/lib/i18n/index.ts` and to `PUBLIC_LOCALES` in `src/lib/i18n/locale.ts`.

## API endpoints

| Endpoint | Access | Answer |
|---|---|---|
| `GET /api/health` | Public | Whether the app answers, and its version. `health.yml` asks daily |
| `POST /api/auth/login/*`, `/api/auth/register/*` | Public; a new passkey needs the setup code, an invitation, a recovery code, or a session and an existing passkey | Signing in and creating passkeys, each in two steps (`options`, `verify`) |
| `POST /api/auth/logout` | Signed in | Signs out on this browser |
| `POST /api/profile/confirm`, `DELETE /api/profile/passkeys/:id`, `POST /api/profile/recovery-code` | Signed in; a new code also needs a passkey again | The person's own ways in |
| `POST /api/invitations`, `DELETE /api/invitations/:id`, `DELETE /api/members/:id` | Owner | Who is in the family |
| `/api/mcp/import` | Connection key | The tools Claude imports with |
| `POST /api/import/upload` | Ticket from `submit_reading` | Compares a PDF with its reading |

## Sign-in

Passkeys only, and every use asks the device to check the person (fingerprint, face or PIN).

- **First person:** `/setup`, with the code in `SETUP_CODE`. It works until somebody has signed up, never again after.
- **Everyone else:** an invitation link from the page "Familie", valid 7 days and once. Its token is after the `#`, which browsers don't send, so it is in no log. Only the owner invites, and removes people: their passkeys and sessions end at once, accounts stay with the holder open again.
- **Lost device:** the recovery code, shown once at sign-up, creates a new passkey, removes all old ones, ends all sessions and is replaced by a new code. Without it, a member is invited again, as a new person, and the owner removes the old entry.
- **Passkey again:** a new passkey or recovery code needs one of the person's passkeys once more, so that a found or stolen session gives no lasting way in. `/api/profile/confirm` asks for one step, the answer counts once and only for that step. Inviting doesn't ask: a stranger would show up under "Familie".
- **Session:** a random token in a `__Host-` cookie, for 7 days after its last use. Removing a passkey ends all the person's other sessions, as the passkey may be a lost device's; so does "Überall sonst abmelden" on the profile page.
- **Hashes:** the database only has hashes of session tokens, invitations and recovery codes.
- **Limits:** changes are only accepted from Pica's own pages, and 30 times a minute per address. The address is stored as a keyed hash and deleted with the next request after a minute.
- **Address:** passkeys belong to the address they were made on. A new address means new passkeys for everyone.

A page calls `requireUser` first, a route is wrapped in `forUser`. `e2e/access.spec.ts` tries every page and route as a stranger and has the list of public ones.

## Family and accounts

`/accounts` lists them by holder, `/accounts/[id]` shows one, and lets the owner change it. Nothing creates an account yet outside the made-up family.

- **One family per installation:** everyone who signs in sees every account. The owner, who set Pica up, is the only one to import and to change accounts.
- **Account:** one account at a bank. Its type is a key with a name per language; a name somebody chooses replaces that name everywhere, until it is cleared.
- **Holder:** whose money it is, for sorting and totals: somebody who signs in, or still open. It gives no rights.

`src/server/accounts.ts` decides all of this; ESLint keeps other code away from the tables.

**What an import stores** (the tables are there, the import doesn't fill them yet):

- **Document:** an imported file, known by its OneDrive ID and its fingerprint, with its status: filed, duplicate or pending.
- **Statement:** one account over one period, which counts once. An account's balance is the closing balance of its latest statement, so it isn't stored anywhere else.
- **Payment:** belongs to its statement. Figures are never changed: a wrong statement is deleted with its payments, then imported again.
- **Account number:** only a keyed hash, to recognize the account.
- **Flag:** what stood out in a document, and the answer.
- **Import log:** every step of every document, such as filed, pending with the reason, or undone. The database refuses to change or delete an entry, whoever asks, and to delete a document that has some. Only the owner of the tables could switch that off.

**Second lock:** Postgres enforces this once more, in case a query forgets it. `asUser` (`src/server/db/client.ts`) runs a transaction as the role `pica_app` for one user. Row-level security shows that role nothing unless the user exists, and lets only the owner add or change anything. It can't read anything about signing in, or make somebody the owner. The lock is against mistakes, not against foreign code running in the app, which could leave the role.

## Data storage

The tables are in `src/server/db/schema.ts`: users, passkeys, sessions, invitations, open passkey requests, the rate limit, and what "Family and accounts" describes. Those for groups and the change log are unused and go once 0.4.0 is live. `withDb` in `src/server/db/client.ts` is the only way to them: a failed query's error quotes its values, so only Postgres's error code gets out.

`release.yml` migrates production on every push to `main`, before a release can deploy (skill `add-migration`).

**Previews** use a Neon project of their own, so nothing of a pull request can reach the family's data. Each pull request has a database there, made from scratch on every push with the made-up family (`scripts/preview-db.ts`). Sign in on `/recover` with the code the job "Preview database" prints; it works once, until the next push. A passkey only works on the deployment it was made on.

## Import

A trial for now: it checks account statements and names a file and folder, but stores nothing. **Only for made-up documents.**

1. Claude reads a PDF and calls `submit_reading`. If the opening balance and the payments don't give the closing balance, it is told to read again.
2. Otherwise it gets a ticket and sends the PDF to the upload address with `curl`.
3. Pica looks for every amount of the reading in the PDF's text and answers with the new name and folder, or says why the file has to wait in the pending folder: locked, a scan or unreadable. The PDF is only held in memory.
4. Claude renames and moves the original. Pica has no access to it. If the name is taken in the pending folder, the file gets a number, so that it doesn't stay in the inbox and get read again every day.

- **Connection key:** `npm run connection-key` makes a random key that is valid for 90 days. The key goes into Claude, as a custom connector with the sign-in method "API key" and the header `Authorization: Bearer`; its hash goes into `IMPORT_KEY_HASH`. Its last day is part of the key. A new hash ends the old key.
- **Ticket:** valid for 10 minutes, signed, and sent in a header, because addresses end up in Vercel's logs. It carries the amounts to look for, as nothing is stored about an import yet, so it can be used more than once in that time.
- **Limit:** 4.5 MB per file, from Vercel.
- **Try it:** `npm run sample-documents -- <folder>` writes made-up PDFs: one good, one that doesn't add up, a scan, a locked and a broken one.

## Security headers

`next.config.ts` sends a content security policy, `noindex` and `no-referrer` with every answer.

## Private data check

`scripts/check-private-data.mjs` fails on documents, keys, and account or card numbers with a valid checksum. It runs on commit and in CI. It can't recognize names or amounts, so review what you commit.

## Environment variables

Values live in Vercel and GitHub, never in the repo. Local development needs none (`npm run dev:sample`).

| Variable | Where | Description |
|---|---|---|
| `DATABASE_URL` | Vercel: set by the Neon integration. GitHub: secret in the environment `Release`, set by hand | Postgres. In Vercel the pooled address, for the app; in GitHub the unpooled one, for migrations |
| `PREVIEW_DATABASE_URL` (secret) | GitHub | The unpooled address of the Postgres for previews, never the one with the family's data |
| `SETUP_CODE` | Vercel | Lets the first person sign up. Make one with `openssl rand -hex 16`; delete it after |
| `APP_URL` | Vercel, GitHub (variable); optional | Public address, such as `https://pica.example`. In Vercel only needed if the project has several addresses, as Vercel then picks the shortest. In GitHub it turns on the daily health check |
| `OPERATOR_NAME` | Vercel; optional | Who runs the installation, shown on the legal page. Read when the app is built, so a change needs a new deployment |
| `IMPORT_KEY_HASH` | Vercel; optional | Hash of the connection key. Without it the import is off. A change needs a new deployment |
| `VERCEL_TOKEN` (secret), `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (variables) | GitHub: the token in the environments `Production` and `Preview` | Deployments from GitHub Actions. `VERCEL_ORG_ID` is the team ID (`team_…`) |
| `RELEASE_APP_PRIVATE_KEY` (secret), `RELEASE_APP_ID` (variable) | GitHub: the key in the environment `Release` | The GitHub App for release-please, so the release PR's checks run without approval |
| `CLAUDE_CODE_OAUTH_TOKEN` (secret) | GitHub; optional | Claude's reviews and `@claude` in pull requests |

## Settings of the services

Set by hand for now, listed here so that they can move to Pulumi.

- **Vercel project:** Next.js preset, Node.js 26, functions in `fra1`, no Git integration (GitHub Actions deploys), Vercel Authentication on everything except the production address.
- **Neon:** two projects in Frankfurt, one for production, connected to the Vercel project for production only, and one for previews, not connected to it.
- **GitHub repository:** squash merges only, with the PR title as the commit title; branches deleted after merging; secret scanning with push protection, Dependabot alerts and updates, private vulnerability reporting, CodeQL default setup; the default Actions token is read-only.
- **GitHub environments:** `Production` and `Preview` wait for the owner's approval; `Release` doesn't. `Production` and `Release` only accept the branch `main`. A secret that reaches real data or deploys is stored in one of them, never for the whole repository: a workflow changed on any branch could read it there.
- **Rules for `main`:** changes only by PR, signed commits, resolved review threads, no force pushes; the checks `conventional-title`, `ci`, `e2e` and `Actions lockfile` must pass.
