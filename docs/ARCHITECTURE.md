# Architecture

What exists today. What is planned, with its decisions, is in [ROADMAP.md](ROADMAP.md).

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
| Tests | Vitest, Playwright with axe |
| Releases | release-please, deployed from GitHub Actions |

Tooling and page frame come from [Gipfelfenster](https://github.com/weiligao/gipfelfenster).

## Code layers

- **`src/lib/`:** pure logic that runs anywhere, importing only `src/lib/`.
- **`src/app/`:** routes, pages and components.

`npm run lint:architecture` enforces the imports, also for the server layer that comes with the database.

## Languages

All pages are in `src/app/[lang]/`. German has no language in its address; `next.config.ts` rewrites it. To add a language, write its dictionary next to `src/lib/i18n/de.ts`, and add it to `src/lib/i18n/index.ts` and to `PUBLIC_LOCALES` in `src/lib/i18n/locale.ts`.

## API endpoints

| Endpoint | Access | Answer |
|---|---|---|
| `GET /api/health` | Public | Whether the app answers, and its version. `health.yml` asks daily |

## Security headers

`next.config.ts` sends a content security policy, `noindex` and `no-referrer` with every answer.

## Private data check

`scripts/check-private-data.mjs` fails on documents, keys, and account or card numbers with a valid checksum. It runs on commit and in CI. It can't recognize names or amounts, so review what you commit.

## Environment variables

Values live in Vercel and GitHub, never in the repo. Local development needs none.

| Variable | Where | Description |
|---|---|---|
| `APP_URL` | Vercel, GitHub (variable); optional | Public address, such as `https://pica.example`. In Vercel only needed if it isn't the project's production address. In GitHub it turns on the daily health check |
| `OPERATOR_NAME` | Vercel; optional | Who runs the installation, shown on the legal page. Read when the app is built, so a change needs a new deployment |
| `VERCEL_TOKEN` (secret), `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (variables) | GitHub | Deployments from GitHub Actions. `VERCEL_ORG_ID` is the team ID (`team_…`) |
| `RELEASE_APP_PRIVATE_KEY` (secret), `RELEASE_APP_ID` (variable) | GitHub | The GitHub App for release-please, so the release PR's checks run without approval |
| `CLAUDE_CODE_OAUTH_TOKEN` (secret) | GitHub; optional | Claude's reviews and `@claude` in pull requests |

## Settings of the services

Set by hand for now, listed here so that they can move to Pulumi.

- **Vercel project:** Next.js preset, Node.js 26, functions in `fra1`, no Git integration (GitHub Actions deploys), Vercel Authentication on everything except the production address.
- **GitHub repository:** squash merges only, with the PR title as the commit title; branches deleted after merging; secret scanning with push protection, Dependabot alerts and updates, private vulnerability reporting, CodeQL default setup; the default Actions token is read-only.
- **GitHub environments:** `Production` and `Preview` wait for the owner's approval.
- **Rules for `main`:** changes only by PR, signed commits, resolved review threads, no force pushes; the checks `conventional-title`, `ci`, `e2e` and `Actions lockfile` must pass.
