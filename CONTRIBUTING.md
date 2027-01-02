# Contributing to Pica

Thank you for contributing! Bug fixes, accessibility improvements and new features are all welcome.

## Table of contents

- [Code of conduct](#code-of-conduct)
- [Reporting bugs](#reporting-bugs)
- [Suggesting features](#suggesting-features)
- [Development setup](#development-setup)
- [Pull request process](#pull-request-process)
- [Commit messages](#commit-messages)
- [Code style](#code-style)
- [Testing](#testing)
- [Kept in step](#kept-in-step)
- [Security vulnerabilities](#security-vulnerabilities)

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). Report unacceptable behavior to the maintainer via GitHub.

## Reporting bugs

1. Search [existing issues](https://github.com/weiligao/pica/issues) to avoid duplicates.
2. Reproduce the problem on the latest `main` branch.
3. Use the [bug report template](https://github.com/weiligao/pica/issues/new?template=bug_report.md). Issues are public: use made-up examples, never real amounts, names, account numbers or documents.

## Suggesting features

Open a [GitHub Discussion](https://github.com/weiligao/pica/discussions) for general ideas, or use the [feature request template](https://github.com/weiligao/pica/issues/new?template=feature_request.md) to open an issue. Check [docs/ROADMAP.md](docs/ROADMAP.md) first: the idea may already be planned. Describe:

- The problem
- Your idea for solving it
- Alternatives you considered

## Development setup

Use Node.js 26 (`.nvmrc`), like CI and production.

```bash
git clone https://github.com/weiligao/pica.git
cd pica
nvm use              # or any version manager that reads .nvmrc
npm install
npm run dev:sample   # http://localhost:3000, with a made-up family; it prints how to sign in
```

No local configuration is needed. The optional variables are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#environment-variables).

`npm install` also installs git hooks ([lefthook](https://lefthook.dev), configured in `lefthook.yml`): lint, format, type check, architecture rules and the docs checks on commit, tests on push. Skip them once with `--no-verify`, or turn them off on your machine with `LEFTHOOK=0`.

### Every CI check on your machine

`npm run check` needs only Node and runs the npm checks CI runs before its build. The other CI steps need more installed; with all of it, you can run what CI runs before you push, except for the job `migrations`, which needs a Postgres server.

| CI step | Needs | Command |
|---|---|---|
| Build | Node | `npm run build` |
| Browser tests (`e2e`) | Chromium for Playwright (once: `npx playwright install chromium`) | `npm run test:e2e` |
| Actions lockfile | [GitHub CLI](https://cli.github.com) with `gh extension install github/gh-actions-lock` | `gh actions-lock --no-fix` |

Coding agents: see [AGENTS.md](AGENTS.md).

### Scripts

| Command | Description |
|---|---|
| `npm run dev:sample` | Development server on an in-memory database with a made-up family; it prints how to sign in. With `SAMPLE_FAMILY=none` the database is empty, setup code `setup` |
| `npm run dev` | Development server on the database in `APP_DATABASE_URL` |
| `npm run db:generate -- --name <what-it-does>` | Write a migration for a schema change |
| `npm run build` | Production build |
| `npm run check` | Run the npm checks CI runs before its build, and list the ones that failed |
| `npm run lint` | Run ESLint |
| `npm run format` | Format with Prettier (`format:check` only checks, as CI does) |
| `npm run typecheck` | Type-check with TypeScript |
| `npm run lint:architecture` | Check layering rules (dependency-cruiser) |
| `npm run lint:unused` | Find unused files, exports and dependencies (knip) |
| `npm run lint:md` | Lint Markdown (markdownlint; `-- --fix` fixes what it can) |
| `npm run lint:paths` | Check that file paths named in the docs exist |
| `npm run lint:wording` | Check American English spellings, "du" and "ss" in German, and the punctuation of each language |
| `npm run lint:mermaid` | Check that Mermaid diagrams in the docs parse |
| `npm run lint:private` | Check that no documents, keys, or account and card numbers are in the repository |
| `npm test` | Run Vitest tests |
| `npm run test:coverage` | Vitest with coverage; fails below the floors for `src/lib` and `src/server` in `vitest.config.ts` |
| `npm run test:e2e` | Browser tests with accessibility scans (Playwright; first run `npx playwright install chromium`) |
| `npm run connection-key` | Make a key for the import and its hash |
| `npm run sample-documents -- <folder>` | Write made-up PDFs for trying the import |
| `npm run generate-icons` | Regenerate the app icons and the README logo |

Before opening a PR, run `npm run check`, and `npm run build` when you touched pages, routes or config. CI also runs the browser tests.

## Pull request process

1. **Open or find an issue** for the change, or name the item in [docs/ROADMAP.md](docs/ROADMAP.md) it belongs to.
2. Create a branch (from the issue with "Create a branch", or `git switch -c <type>/<short-title>`). Fork the repo if you don't have write access.
3. **One small, logical change per PR.** Look at the open ones first, so that nobody does the same work twice.
4. **Update tests** for any logic changes.
5. **Try a change on a page** like a user would, at phone and desktop width.
6. **Fill in the template** with its checklist, and describe how the change was checked.
7. A maintainer reviews your PR. To update its branch, merge `main` rather than rebase, and don't force-push shared branches.

## Commit messages

All commits must be [signed](https://docs.github.com/en/authentication/managing-commit-signature-verification/signing-commits) with a GPG or SSH key; branch protection blocks unsigned ones.

[release-please](https://github.com/googleapis/release-please) makes versions, releases and the changelog from [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):

```text
<type>(optional scope): <short summary>

[optional body]

[optional footer(s)]
```

| Type | When to use | SemVer impact |
|------|-------------|---------------|
| `fix:` | Bug fix | Patch |
| `feat:` | New feature | Minor |
| `feat!:` / `fix!:` / `<type>!:` | Breaking change (indicated by `!`) | Major |

Use the imperative mood in the summary: **"add search"**, not ~~"added search"~~.

**The PR title is what counts:** PRs are squash-merged, and the commit on `main` takes the PR's title. `.github/workflows/pr-title.yml` fails if it doesn't start with `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore` or `revert`; to fix it, edit the title, without a new push.

Every PR runs the checks in `.github/workflows/ci.yml`. A Vercel preview deployment waits until the owner approves it in the workflow run ("Review deployments"); a PR can be merged without one. It shows a made-up family (ARCHITECTURE, "Data storage"). All projects in the Vercel team share the plan's limit of 100 deployments a day. Deployments run from GitHub Actions with the Vercel CLI, not Vercel's Git integration; the GitHub environments `Production` and `Preview` require the owner's approval, and previews sit behind Vercel Authentication. After each merge, `release.yml` runs the same checks on `main` again. Merging the release PR deploys to production only when those pass and the owner approves the deployment in the workflow run.

## Code style

Prettier and ESLint decide most questions; [AGENTS.md](AGENTS.md) has the full rules. In short:

- **Functional React components** with named exports (Next's `page`, `layout` and route files are the exceptions); a component's file has its name, in PascalCase.
- **`"use client"`** only where a component needs it.
- **No `any`**: TypeScript strict mode is on; **`import type`** for type-only imports; braces on every `if`.
- **Tailwind CSS** for styling.
- **UI text** in `src/lib/i18n/` (English, Simplified Chinese and Swiss Standard German), never as a literal in a component.
- **Simple and consistent**: the simplest solution that does the job, and the shared buttons, forms and colors ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#design)). One thing has one name ([docs/GLOSSARY.md](docs/GLOSSARY.md)).
- **Accessibility first**: keyboard support, visible focus, layouts that work at phone width (WCAG 2.2 AA).

## Testing

Unit tests use [Vitest](https://vitest.dev). Test files live next to the code they cover as `*.test.ts`.

- Add a test for every new function or non-trivial logic change; when fixing a bug, add a test that fails without the fix.
- A test must fail when the behavior it covers changes. Break the code once to see it.
- Tests must be deterministic: fake timers for dates, mocks for `fetch`.
- Tests and builds never send requests to other services.
- Browser tests (Playwright) live in `e2e/` and run with `npm run test:e2e`. They cover desktop and phone widths and check every page with axe (WCAG 2.2 AA).

## Kept in step

These files are the same in the owner's other repositories, copied by hand:

- **The same:** `tsconfig.json`, `.markdownlint-cli2.jsonc`, `CODE_OF_CONDUCT.md`, `.claude/hooks/`, `scripts/check-mermaid.mjs`, `.github/dependabot.yml`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/workflows/claude.yml`, `.github/workflows/pr-title.yml`.
- **A few lines differ:** `lefthook.yml`, `eslint.config.mjs`, `knip.json`, `.prettierignore`, `.dependency-cruiser.cjs`, `scripts/check-doc-paths.mjs`, `scripts/check-wording.mjs`, `src/app/components/styles.ts`, `.github/workflows/claude-code-review.yml`, `.github/ISSUE_TEMPLATE/`.
- **Shared wording:** `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `SECURITY.md`, the skill `verify-change`, the introductions of `docs/ARCHITECTURE.md`, `docs/ROADMAP.md` and `docs/GLOSSARY.md`, "Design" in `docs/ARCHITECTURE.md`, and the terms other apps use too.

## Security vulnerabilities

Don't open public issues for them. Report them privately via [GitHub private vulnerability reporting](https://github.com/weiligao/pica/security/advisories/new). See [SECURITY.md](SECURITY.md).
