# Architecture

How Pica works today. What comes next is in [ROADMAP.md](ROADMAP.md), the rules for changing code in [AGENTS.md](../AGENTS.md), setup and scripts in [CONTRIBUTING.md](../CONTRIBUTING.md).

## Principles

- **Private:** one installation serves one household. Nothing is listed by search engines, and there is no usage tracking.
- **Nothing private in the repo:** it is public. Figures, names, notes and settings belong in the installation's database, originals in the family's own storage.
- **Pica checks, Claude reads:** a reading is never trusted; it is compared with the document it came from.
- **Simple:** the simplest solution that does the job and is easy to maintain. More complexity needs a benefit that is worth its cost.
- **Made for one family, but not tied to it:** nothing in the code names the installation. What differs is an environment variable or a setting in the app.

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

## Code layers

- **`src/lib/`:** pure logic that runs anywhere, importing only `src/lib/`.
- **`src/server/`:** server only: database (`db/`), sign-in (`auth/`), import (`import/`), exchange rates (`currencies.ts`), price indexes (`price-indexes.ts`), what securities invest in (`holdings.ts`), and a file for each part of the finances, listed under "Family and accounts".
- **`src/app/`:** routes, pages and components.

`npm run lint:architecture` enforces the imports.

## Design

The rules are in [AGENTS.md](../AGENTS.md), "Design". The shared parts, in `src/app/components/` unless another folder is named:

- **Colors:** `src/app/globals.css`, each for light and dark. Charts use `partColor` in `styles.ts`, whose neighbors also differ for who is color-blind, always with a legend. ESLint refuses Tailwind's own colors.
- **Buttons and fields:** `styles.ts`: `primaryButton`, `secondaryButton`, `dangerButton` for what takes something away, `finalDangerButton` for the last click before it, `field`, `textLink`. `Select` is as wide as its longest choice. A button says itself what it does, without a title right above it.
- **Pages:** `AppPage` with the menu (`menu-pages.ts`), `ContentPage` for texts, `StatusPage` for errors. A page has one name in the menu, the title and the text. `BackLink` leads to where somebody came from, `ScrollToTop` back up on a phone.
- **Questions and messages:** `Confirm` before what can't simply be taken back, never the browser's own dialogs (ESLint). `Notice` shows a result at the window's edge, so that nothing moves; `Steady` keeps room for a text that changes.
- **Explanations:** `Explained` opens one on a click on its title, `Disclosure` shows more of a page. On `/import` they are always visible, as what is there has to be read each time.
- **Filters:** `Chips` for few, fixed choices and people; a list that grows, such as categories, is one line that opens. `PeriodSelect` is the only filter for time.
- **Lists:** accounts by person, then bank, type and name; people by name, whoever is signed in first (`byBank`, `byHolder` in `src/lib/family.ts`). Charts go from the highest to the lowest.
- **Icons** are drawn, such as the arrow of `RowLink`, not characters in the text. A status is a colored badge with words.

## Languages

All pages are in `src/app/[lang]/`, but no address names a language, so a link opens in the language of whoever follows it. `next.config.ts` serves the one chosen on `/profile` (a cookie, for 400 days), or else the browser's first one, or else English. To add a language, write its dictionary next to `src/lib/i18n/en.ts` and add it to `src/lib/i18n/index.ts` and `src/lib/i18n/locale.ts`.

- **One name per thing:** [GLOSSARY.md](GLOSSARY.md).
- **The privacy and legal pages** have a file per language next to their `page.tsx`, kept in step.
- **Not translated:** names, a bank's texts, file and folder names.
- **Official terms** such as "Säule 3a" stay as they are on the documents, with an explanation.
- **An unknown address** answers in English, as it leads to no language.

**Links to the home page:** every `<Link>` to `/`, also with a query, needs `prefetch={false}`. On Vercel, Next.js 16.5.3 otherwise requests the rewritten `/` about 20 times a second while a page is open, which used up most of the Hobby plan's monthly requests in two days (January 2027). It doesn't happen locally; `e2e/home-links.spec.ts` checks the links.

## API endpoints

| Endpoint | Access | Answer |
|---|---|---|
| `GET /api/health` | Public | Whether the app answers, and its version. `health.yml` asks daily |
| `POST /api/auth/login/*`, `/api/auth/register/*` | Public; a new passkey needs the setup code, an invitation, a recovery code, or a session and an existing passkey | Signing in and creating passkeys, each in two steps (`options`, `verify`) |
| `POST /api/auth/logout` | Signed in | Signs out on this browser |
| `PATCH /api/profile` | Signed in | The currency the person sees totals in |
| `POST /api/profile/language` | Signed in | The language of the pages in this browser, in a cookie |
| `POST /api/profile/confirm`, `DELETE /api/profile/passkeys/:id`, `POST /api/profile/recovery-code` | Signed in; a new code and removing a passkey also need a passkey again | The person's own ways in |
| `DELETE /api/profile/sessions` | Signed in | Signs the person out everywhere else |
| `POST /api/invitations`, `DELETE /api/invitations/:id`, `DELETE /api/members/:id` | Owner; inviting also needs a passkey again | Who is in the family |
| `PATCH /api/accounts/:id` | Signed in | Changes an account |
| `POST /api/accounts/:id/borrowers` | Signed in | Who the names printed for a loan are |
| `POST /api/properties`, `PATCH` and `DELETE /api/properties/:id`, `POST` and, except for `/contacts`, `DELETE` on its `/shares`, `/values`, `/mortgages`, `/contacts`, `/documents` and `/years` | Signed in | Adds, changes or deletes a property, who owns it from a day on, what it was worth on a day, which mortgages and documents are for it, whom to reach about it, or what its manager's statement of a year says |
| `PATCH` and `DELETE /api/contacts/:id` | Signed in | Changes or deletes a contact of a property |
| `POST` and `DELETE /api/accounts/:id/deposit-terms` | Signed in | Saves the interest and the last day of a time deposit, or removes them |
| `POST /api/accounts/:id/plans` and `/repayments`, `DELETE /api/plans/:id` and `/api/repayments/:id` | Signed in | Saves how a loan is paid back, by a plan or a single repayment, or removes it |
| `PATCH /api/flags` | Signed in | Says whose several new accounts are, or that several figures are right, all or none |
| `PATCH /api/flags/:id`, `/api/documents/:id` | Signed in; taking an import back only the owner | Answers a question, closes a file that waited, or takes an import back |
| `PATCH /api/payments/:id` | Signed in | Sets the category of a payment, or of all with its payee |
| `POST /api/payments/:id/checks` | Signed in | Notes that a payment that stood out is in order |
| `POST /api/balance-alerts`, `PATCH` and `DELETE /api/balance-alerts/:id` | Signed in | Adds or removes an alert for an account's balance, or notes that the balance is in order |
| `PATCH /api/suspicion-limits` | Signed in | Changes the limits for payments that stand out |
| `PATCH /api/payments/:id/property` | Signed in | Assigns a payment, or all with its payee, to one or several properties or to none |
| `POST /api/tenancies`, `PATCH` and `DELETE /api/tenancies/:id`, `POST` and `DELETE` on its `/rents` and `/deposit`, `DELETE` on its `/contact` | Signed in | Adds, changes or deletes who rents a property, what they pay from a day on and their deposit, or deletes the contact of a tenant who has left |
| `POST /api/retirement`, `POST` and `DELETE /api/retirement/:id` | Signed in | Saves what all retirement forecasts assume, or saves or deletes what one person's starts from |
| `POST /api/tax-residencies`, `DELETE /api/tax-residencies/:id` | Signed in | Saves or deletes where somebody lives for taxes from a day on |
| `PATCH /api/company-expenses/:id` | Signed in | Marks a payment as a work expense, or takes the mark away |
| `PATCH /api/company-expenses`, `DELETE /api/company-expenses` | Signed in | Notes whether work expenses were paid back, or with which salary; or that they were declined, which takes the mark away |
| `PATCH /api/holdings/:id` | Signed in | Sets the class of a position's security, wherever it is held |
| `POST /api/accounts/:id/absences`, `DELETE /api/absences/:id` | Signed in | Notes that a statement doesn't exist, or removes the note |
| `POST /api/payments` | Signed in | Finds payments. Not a `GET`, so that what somebody searches for is in no log |
| `GET /api/dry-run` | Owner | A `version` that changes when Claude does something in the dry run |
| `POST /api/dry-run`, `DELETE /api/dry-run` | Owner | Starts a dry run of the import, or ends it and deletes its report |
| `POST /api/pdf-passwords`, `DELETE /api/pdf-passwords/:id` | Signed in | Saves the password of protected PDFs, or removes it |
| `PATCH /api/import-folders` | Owner | Sets the folder to import from, and another one for dry runs |
| `/api/mcp/import` | Connection key | The tools Claude imports with |
| `POST /api/import/open` | Ticket from `open_protected` | Opens a protected PDF and answers with its text |
| `POST /api/import/upload` | Ticket from `submit_reading` | Compares a PDF with its reading |
| `POST /api/import/files` | Ticket from `send_files` | Takes a reading and its PDF together, for several files one after the other |
| `POST /api/import/numbers` | Ticket from `send_again` | Takes the PDF of an imported statement once more, and adds hashes of its payments' numbers |
| `GET /api/cron/rates` | `CRON_SECRET`, which Vercel sends | Fetches new exchange rates, and deletes expired readings and files of a dry run, daily |
| `GET /api/cron/instruments` | `CRON_SECRET`, which Vercel sends | Looks up what new securities invest in, daily |
| `GET /api/cron/price-indexes` | `CRON_SECRET`, which Vercel sends | Fetches new values of the consumer price indexes, daily |

## Sign-in

Passkeys only, and every use asks the device to check the person (fingerprint, face or PIN).

- **First person:** `/setup`, with the code in `SETUP_CODE`. It works until somebody has signed up, never again after.
- **Everyone else:** an invitation link from `/settings`, valid 7 days and once. Its token is after the `#`, which browsers don't send, so it is in no log. Only the owner invites, and removes people: their passkeys and sessions end at once, accounts stay with the holder open again.
- **Lost device:** the recovery code, shown once at sign-up, creates a new passkey, removes all old ones, ends all sessions and is replaced by a new code. Without it, a member is invited again, as a new person, and the owner removes the old entry.
- **Passkey again:** adding or removing a passkey, a new recovery code and an invitation need one of the person's passkeys once more, so that a found or stolen session gives no lasting way in and can't take one away. `/api/profile/confirm` asks for one step, the answer counts once and only for that step. Nobody can join under a name that is taken, and open invitations end when the owner signs out everywhere else, removes a passkey or uses the recovery code.
- **Session:** a random token in a `__Host-` cookie, for 7 days after its last use, and 90 days at most. Signing out also leaves Pica's other tabs in that browser. Removing a passkey ends all the person's other sessions, as the passkey may be a lost device's; so does "Überall sonst abmelden" on the profile page.
- **Hashes:** the database only has hashes of session tokens, invitations and recovery codes.
- **Limits:** changes are only accepted from Pica's own pages, and 30 times a minute per address. The address is stored as a keyed hash and deleted with the next request after a minute.
- **Address:** passkeys belong to the address they were made on. A new address means new passkeys for everyone.

A page calls `requireUser` first, a route is wrapped in `forUser`, which also checks the origin and the rate, or only reads through `forOwnerToRead`. `e2e/access.spec.ts` tries every page and route as a stranger and has the list of public ones.

## Family and accounts

`/accounts` lists them by holder and bank, `/accounts/[id]` shows one, and lets everybody change it. The import creates them.

- **One family per installation:** everyone who signs in sees every account. The owner, who set Pica up, is the only one to import, to take an import back and to invite people. Everybody changes accounts and answers what is under "To check", so that it can be shared out. That includes saying that a statement with an unknown number belongs to another account, which takes the imports with that number back while its question is open.
- **Account:** one account at a bank. Its type is a key with a name per language; a name somebody chooses replaces that name everywhere, until it is cleared.
- **Online banking:** each bank, pension fund or insurance can have the address where people sign in (`banks.website`), which its accounts link to. Only a person types it in, never the import, as a false one could lead to a copied sign-in page. Only `https` (`src/lib/website.ts`).
- **Holder:** whose money it is, for sorting and totals: somebody who signs in, or still open. It gives no rights.

**Where the figures are shown:**

- **The menu** (`src/app/components/menu-pages.ts`) has every page with a place of its own once, in groups, under the name of its title: next to the page, or on a narrower window in a bar at the bottom with the pages used most and a button for all. It says how much there is to check (`src/server/checks.ts`); the page doesn't wait for that. Every page for who is signed in is a `SignedInPage` and names its place in the menu.
- **`/`:** all balances and the family's part of its properties added up in one currency, also per holder, and how much there is to check. One note below the total says why it may still change: how much of it is in balances with an open question (`unconfirmed` in `src/lib/questions.ts`; they count at once), and transfers with one side missing. An account without an owner isn't in it, as that changes no total. A mortgage counts once it is assigned to a property with a value (`wealthFor` in `src/server/accounts.ts`). Until then it has a line of its own there and on `/assets` and counts in no sum: without the value of the home, the total would be far too low.
- **`/assets` ("Allocation"):** how the assets are spread by what they are invested in and by currency, property being a part of its own, in percent and in the viewer's currency (`src/lib/spread.ts`); everybody's together, or one person's. An account in the minus is a debt, whatever its kind: debts are listed apart and count in no share. The total, and each person's, are only on `/`. By what they are invested in, each position of a depot or a Säule 3a counts by its class, an account with interest as cash, and a pension fund or life insurance by itself. The page says from which days the balances are. Without a rate it shows no shares. Below, each kind of asset by what it earned in a year, and all securities by their return, the best and the worst first ("Returns" below).
- **`/properties`:** every property with its value, mortgages and what is left, and the family's part of all together. `/properties/[id]` has three parts: what it is worth, who owns it and its mortgages; what is left of its rent, and who rents it; yearly figures, contacts, documents and details; everybody can change them. Rent and upkeep that belongs to no property yet is listed there, to assign it with one click.
- **`/family-balances` ("Within the family"):** what each two people transferred to each other, in both directions, with the difference and every transfer (`src/lib/family-balances.ts`), from three people on also as a chart with an arrow for each direction (`src/lib/flow-chart.ts`). Some people can be combined, until the page is left: they count as one, and what they gave each other is left out. It covers all imported statements, from the first day to the last, or one year of them. Each amount is converted with the rate of its day. Transfers count between accounts with different holders. Only on request, shares of other payments count too, which are calculated and never moved, so the page names no debts:
  - **Rents and costs** of a property (`src/server/paid-for-others.ts`): whoever's account paid or received them did so for the other owners in the family, by the shares on that day.
  - **Mortgage interest:** a payment with the amount that a bank's document asks for, up to 14 days from when it was due (`src/lib/loan-payments.ts`). Only the interest in it counts, split like the debt ("Properties"). Without such a document, a payment that is only interest counts if somebody assigned it to a property.
  - **Left out,** with their number on the page: payments where the account's holder, the owner, the property or the interest is unknown. Repayments of a mortgage don't count.
- **`/regular` ("Recurring"):** income and fixed costs that come regularly, each with its amount per month, since when and when it last came ("Regular payment" below), what is left, and the loans whose interest isn't in it; everybody's together, or one person's. In the viewer's currency with the latest rates.
- **`/retirement` ("Retirement"):** what each person could live on after retirement, see "Retirement forecast".
- **`/taxes` ("Taxes"):** what Pica has for each person's tax returns of the last two years, see "Tax figures".
- **`/company-expenses` ("Work expenses"):** the payments marked as work expenses, by person and month (`src/lib/company-expenses.ts`), and the employer's repayments. Of the open ones, a person chooses which to copy as a table, to hand them in, and which were paid back or declined, also from several months.
- **`/accounts/[id]`:** the balance, also at the end of each statement as a chart (`src/lib/balances.ts`), a link to the payments, what a depot or a Säule 3a in funds holds, what the value of a pension fund or life insurance means and the pension expected from it, also as a chart by age (`src/lib/pensions.ts`), the interest, repayment and borrowers of a loan, what was paid back of it and its plan ("Amortization" below), what a depot earned and cost per year and in all, with its purchases, sales and payouts ("Returns" below), the statements, which are missing, and which somebody said don't exist. `/accounts/[id]/[statement]` has its payments or positions; there everybody can correct a payment's category or a position's class, assign a payment to a property or mark it as a work expense, a transfer leads to its other side, and the owner can undo the import.
- **`/payments`:** the payments of all accounts, newest first, 50 at a time. They can be searched by the bank's text or an exact amount, and filtered by category, account and person, several of each, and by days and direction; a filter applies at once. Above them is what all found add up to: in, out and the difference (`src/lib/flows.ts`), and a chart of it per month, which can be split by category, person or account (`src/lib/months.ts`); choosing a part fades the others, as not all colors differ for everyone. It marks months in which a cash account has no statement for some days; other accounts only if somebody filters by them, as they may get one a year. Without a rate there is no chart. Each payment leads to itself on its statement (`src/lib/payment-link.ts`), as everywhere. The browser keeps the search for the way back (`history.state`).
- **`/documents`:** every file Claude has brought: those that wait, then by year of the day they are about, newest first (`allDocuments` in `src/server/figures.ts`), found by name and kind. `/documents/[id]` has its status, folder, entries in the import log, and a link to the original. Pica makes that link from the file's ID (`src/lib/import/onedrive.ts`).
- **`/settings` ("Settings"):** what is for the whole app: who is in the family, with invitations for the owner, the passwords for PDFs, and for the owner `/import/setup` and `/import`. The rules for hints are only under `/check`. What is only for oneself, such as the currency and passkeys, is on `/profile`.
- **`/check` ("To check"):** open questions by topic, those about a balance that may be wrong first, and by person within it (`src/lib/questions.ts`), each with the file, the balances before and after, why Pica asks on a click, and its answers, the recommended one first, with what they do; new accounts that name the same person confirmed at once; what is asked about the figures of one document is one question; payments that stand out; balances past a limit somebody set; the suggested end of time deposits, to confirm; files that wait, with what to do; and the accounts with missing statements, by person. Those that ended more than a year ago are only shown on request, and don't count on `/`. `/check/rules` has the rules for payments that stand out; everybody can change their limits, for the whole family, and add alerts for balances. The page also asks whether the contact of a tenant who has left can be deleted.
- **`/deadlines` ("Deadlines"):** what has to be done by when, soonest first, each with a link to the statement or account it comes from ("Deadline" below). The overview says how many come up soon: within three months, or a year for the end of a fixed rate.
- **`/log` ("Log"):** what happened to each document and what people changed, newest first and some at a time: everything, only the import or one person's, by day or by owner and account (`src/lib/change-groups.ts`; "Log" below).
- **`/import`, from the settings, only for the owner:** how to do a dry run, and its report. `/import/setup` has the folders to import from and the text to give Claude.
- **The way back** above a title (`BackLink`) leads to the page somebody came from, with its search and place on the page, and names it (`src/lib/way-back.ts`). The browser's own list of the tab's pages says which (Navigation API); Pica stores nothing. Without one before, as after opening a bookmark, or in a browser from before 2026, it leads to the page above. A page of the menu has one only for who comes from a single account, statement, document or property.

`src/server/accounts.ts` decides who may change an account and what everybody has, `src/server/amortization.ts` its amortization plans, `src/server/asset-returns.ts` what each kind of asset earned, `src/server/balance-alerts.ts` alerts for its balance, `src/server/deadlines.ts` what has to be done by when, `src/server/properties.ts` changes properties, `src/server/property-payments.ts` which payments belong to them, `src/server/tenancies.ts` who rents them, `src/server/contacts.ts` whom to reach about them, `src/server/property-documents.ts` which documents are about them, `src/server/import/store.ts` what an import adds, `src/server/import/review.ts` what is taken back or answered, `src/server/import/dry-run.ts` what a dry run notes, `src/server/categories.ts` what a payment was for, `src/server/log.ts` puts the log together, `src/server/changes.ts` reads the change history for it, `src/server/company-expenses.ts` which are work expenses, `src/server/suspicious.ts` which payments stand out, `src/server/regular.ts` which are regular, `src/server/taxes.ts` what belongs in a tax return, and `src/server/figures.ts`, `payments.ts` and `transfers.ts` read; ESLint keeps other code away from the tables.

**What an import stores:**

- **Document:** an imported file, known by its OneDrive ID and its fingerprint, with its status: filed, duplicate or pending, undone if its figures were taken back, or closed if somebody is done with one that was pending. The last three are read again if the file is back in the inbox.
- **Other documents,** such as terms and conditions or invoices: only their kind and their place. Nothing in them is read or checked, so Claude alone decides what they are.
- **Statement:** what one account was worth on a day, which counts once. An account's balance is the closing value of its latest statement, so it isn't stored anywhere else. Its `kind` says what is in it, and never follows from the account's type, as a Säule 3a can have both:
  - `movements`: a period with its opening balance and every payment
  - `holdings`: what the account held on one day, in the table `holdings`: each position with its name, ISIN, class, units, price and value. What one cost is kept as printed, unproven and in no total
  - `value`: only what it was worth on one day, as for a pension fund from work, a life insurance or a Riester contract. The table `terms` has what was paid in, the state's allowances and the interest of that year, if printed, and a life insurance's surplus, which the value includes
  - `loan`: what was owed on one day, as a negative value. `terms` has the rate and until when it is fixed, the interest with its days, repayment, fees, and what had to be paid by when. The table `borrowers` has who owes it, as printed, each with their share as a fraction if the document has shares
- **Trade:** what happened in a depot or a Säule 3a in funds, in the table `trades`: a purchase, sale, payout or fee, or units that came or went without money, such as by a split or a move to another depot. Each belongs to its document, not to a statement, and has its day, ISIN, units and price, its amount, and its fees, Swiss withholding tax and other taxes in the currency of the amount. The bank's order number is only kept as a hash. It changes no balance. If two documents have the same one within 7 days, it counts once (`src/lib/trades.ts`).
- **Returns** (`src/lib/returns.ts`) are worked out on every visit, per calendar year, from the last statement of one year to the last of the next, or from the first there is:
  - **Gain:** the value at the end, sales and payouts, less the value at the start, purchases and custody fees. Before taxes, after the fees paid; costs inside a fund are already in its price. Cash doesn't count.
  - **The whole time:** the same from the first statement to the latest. If that is longer than a year, also the return per year (internal rate of return) and the fees per year.
  - **Percent:** the gain of the money invested on average, each amount weighted by its days (modified Dietz).
  - **Only if nothing is missing:** the units before, plus what came, less what went, have to be the units after, for every security. Otherwise there is no return, and the page says which units don't fit. A missing payout or fee can't be noticed.
  - **Currency:** the depot's, other amounts with the stored rate of their day.
  - **Ranking:** `/assets` has every security of all depots by its percent, each by itself, so that one with something missing keeps out no other. They are in the viewer's currency for totals, so exchange rates are part of it.
- **Kinds of assets compared** (`src/lib/asset-returns.ts`): for each calendar year that is over, the gain of the money invested on average, in the viewer's currency for totals with the rate of each day. Whatever lacks a figure is left out and named.
  - **Savings:** interest, less the bank's fees. Without statements for the whole year there is no return, as interest is often paid once. Nor if an account has income that isn't marked as interest.
  - **Time deposits:** by their rate and the days they ran, whenever the interest is paid.
  - **Pension funds and life insurances:** the interest on the certificate; what was paid in counts from the middle of its year.
  - **Property:** rent less costs, and the change in value, of its whole value, each person's part. Mortgage interest isn't taken off. Between two values the change is spread evenly; after the latest there is none. Without rent, costs or a change there is no return.
  - **Depots:** as above, from statement to statement, if they are at most 400 days apart.
- **Realized and unrealized** (`src/lib/price-gains.ts`): what a security gained by its price since the purchase, for what was sold and for what is left. In the currency of its price, without dividends, fees and exchange rates. Units sold cost the average of all held. The cost comes from the purchases, or else from the purchase price the first or the latest statement prints, which nothing proves; otherwise the page says that it isn't known.
- **Expected pension:** what a document expects somebody to get at an age, a month or a year, or as a capital, in the table `expected_pensions`: every forecast printed, with the yearly interest or return it assumes whether it is guaranteed, cautious, medium or optimistic, and whether the document calls the age the ordinary one to retire. It belongs to a statement of any kind, is never part of a balance or total, and the account shows the latest document's. Nothing proves it, except that it is printed.
- **Amortization:** how a mortgage or loan is to be paid back, in the table `amortization_plans`. Everybody can type in a plan, as interest notices have only the next repayment: an amount, how often, and the first and last payment. With a rate, the amount includes interest, as usual in Germany, so that each payment pays back a little more (`src/lib/amortization.ts`). A plan counts until the next one starts. Single repayments (`extra_repayments`) come on top of it. One planned for the last days before a statement may be booked there or not: the debt before tells which. The page of the loan shows the debt expected from the latest statement on, for 30 years at most, apart from the known one, and what was paid back from one statement to the next. Only statements say what is owed.
- **Terms of a time deposit:** its yearly interest and last day, from a statement (`rate` and `fixed_until` in `terms`) if it prints them, or typed in by anybody (`time_deposit_terms`). What was typed in counts until its last day is over, then a statement that goes on longer. If neither says an end, Pica suggests one from the payment that opened the deposit, if that names its number and a term such as "9 Monate"; it counts once somebody confirms it.
- **Deadline** (`src/lib/deadlines.ts`): worked out on every visit, not stored, from today on and only for accounts with a balance other than zero:
  - The end of a fixed rate, from the latest document that says something about the rate, or else the end of a plan that includes interest
  - The last day of a time deposit
  - Each single repayment planned, and of every loan's plan only the next one, in a list of its own
  - December 31 for paying into a Säule 3a, once for each holder of a pension account in francs, unless their retirement forecast says that they retired in an earlier year. Pica can't tell a vested benefits account apart, into which nobody can pay
- **Payment:** belongs to its statement. Figures are never changed: a wrong statement is deleted with its payments, then imported again.
- **Payee and category:** Claude reads who got or sent the money, which has to be part of the payment's text, and suggests one of the categories in `src/lib/categories.ts`. Pica can't check a suggestion; it changes no balance. What somebody chooses is kept apart from it, for all payments with that payee, also later ones, or for one alone. One payment's own choice counts most, then its payee's, then Claude's.
- **Work expense:** a payment that somebody marked as paid for their employer, next to its category, in the table `company_expenses`; money that came in is marked as the employer's repayment. Neither counts in the sums on `/payments`. It is the account's holder who paid. A repayment pays back the oldest month whose expenses in its currency, all from before it, add up to exactly its amount, worked out on every visit. What came with a salary, somebody assigns to it (`salary_id` of each expense): that part of the salary counts in no sum, and if its import is undone, the expenses are open again. For anything else, somebody says that the month was paid back (`is_repaid`). Both are kept per payment, so that one marked later is still open. A transfer can't be marked, as a card's bill would count its payments twice.
- **Class of a position:** what it invests in, so a fund for shares is shares. What somebody chooses counts most, then ESMA's register, then Claude's suggestion. The first two are kept apart, per ISIN, and count in every account and statement, also later ones.
- **ESMA's register** of instruments (FIRDS) is asked once a day for the ISINs that are new, by a Vercel cron job (`/api/cron/instruments`, between 17:00 and 18:00 UTC), and the answers are stored in `instruments`. Pages and imports only read those, so nothing waits for the register. Its CFI code tells the class (`src/lib/cfi.ts`) and which funds are ETFs; these link to their page on justetf.com. What it doesn't have, such as Swiss funds that aren't traded on an exchange, is asked for again after 30 days. It sees the ISINs, but nothing about the family.
- **Transfer:** money that only moved between two of the family's accounts (`src/lib/transfers.ts`), worked out on every visit, not stored: the same amount and currency left one account and reached another at most 5 days apart. As that can be chance, one side's category has to be a transfer within the family or a card's bill, or both are open. A payment for which somebody chose another category is none. In the sum of the payments found, it is left out only if both accounts are among those looked at: for one person alone, money to another is money out. If Pica doesn't know the other account, the category decides. Money into a pension, investment or loan account is always money out. What a loan's own account lists, such as interest, counts only if that account is chosen, as it is paid from another.
- **Transfer with one side missing** (`oneSided`): a payment that is a transfer by its category, or has none, and whose text names the last digits of another account in the same currency whose latest statement ends before the other side could be there. Also money put into a time deposit, which always comes from another account. Until that statement comes, the total is too low or counts the money twice, so `/` says it below the total and `/check` names each. Nothing is corrected.
- **Payment that stands out** (`src/lib/suspicious.ts`): worked out on every visit from all payments of accounts for spending, without transfers. Only what somebody found in order is stored, per payment and reason, in `payment_checks`. Limits with "by default" can be changed; `suspicion_limits` has only those that were, so the others follow the code. Amounts are in the payment's own currency, and days count back from the newest payment:
  - `twice`: the same amount, by default from 50, to the same payee, by default within 14 days, from any account; without a payee, with the same text. Not cash, and not if it happened twice before, as then it is a habit. For a year
  - `high`: by default more than 2 times, and at least 100 more than, the most this payee got in the year before, from three payments on. For 90 days
  - `unknown`: by default from 500, to a payee that no payment had before, on an account with payments from at least 180 days earlier. Not cash, and not if the payee couldn't be read. For 90 days
  - `overdue`: money in or out that came every month (four times), quarter, half year or year (three times), but not since, although the account's statements go on for long enough: by default until 5 days after the latest day it could have come. Two rhythms with the same payee hide each other. For 90 days
- **Balance alert** (`balance_alerts`, `src/lib/balance-alerts.ts`): somebody wants to be told if an account's balance is below or above an amount in its currency. Only the latest statement's closing balance counts, not the days between. Confirming it stores that balance's day (`seen_day`), so a later statement points it out again. One for a loan can't be chosen on the page.
- **Regular payment** (`src/lib/regular.ts`): worked out on every visit, not stored, from the same payments, without work expenses. What one person pays to or gets from one payee in one currency is regular if it came every month, quarter, half year or year at least three times, or twice for a yearly bill such as an insurance or a subscription:
  - Payments of one day count as one. At most one in four may be outside the rhythm, such as a 13th salary. If all of a payee's payments show none, those of about the same amount are looked at apart, as for two contracts
  - Amounts may differ for a salary, a rent or a bill; for anything else, two of three must be within 25% of the one before
  - A payment may be missing only on days without a statement, and two must have come in a row. It ended once the statements go on without it until 5 days after the latest day it could have come, or are 180 days behind
  - The amount is the middle one of the last three if it comes every month, so that a bonus doesn't count, otherwise the latest
  - A loan's interest from its latest notice is named next to the sums, not added, if no regular cost has the amount of one of its notices. If a cost for a loan fits none, no loan is named, as it could be that one
  - Never regular: cash, groceries, restaurants, investments, pension saving, buying property, deposits and transfers
- **Account number:** only a keyed hash, to recognize the account.
- **Numbers of a payment** (`payment_numbers`, `src/lib/import/payment-numbers.ts`): who it was with and what for, each only as a keyed hash: the other account's IBAN (`account`), who collected a direct debit (`creditor`) and with which permission (`mandate`), and the reference (`reference`). No page uses them yet.
  - **Where from:** Pica finds them in the PDF itself, where the payment's stored text has the last four digits. What could be two numbers is left out, and the payment's own account
  - **Only a hint:** several payees can share an account, as with a payment service, and some banks print none of them. So they may suggest what belongs together, never decide it
  - **Own accounts:** `account_numbers.iban` is the same hash, whatever the account's currency, so that a transfer can be found between two
  - **Statements from before** (`documents.has_numbers` is false): Claude sends the originals once more (`send_again`), without reading them. Pica knows each by its content and adds only the hashes
- **Flag:** what stood out in a document, and the answer. If a new number turns out to be another account's, every import with that number is taken back, the number forgotten, and the files get an account of their own the next time. After a wrong "yes", the owner can still say so on the statement's page.
- **Absence:** the days for which somebody said the bank has no statement, or from when none will come anymore. The former no longer count as missing, but the payments' chart, rents and taxes still say that nothing is known of them.
- **Import log:** every step of every document, such as filed, pending with the reason, or undone. The database refuses to change or delete an entry, whoever asks, and to delete a document that has some. Only the owner of the tables could switch that off.
- **Log** (`src/server/log.ts`): the import log and the change history on one page, never stored together. What a document's entry says is worked out from what is stored now, so it also covers older imports:
  - **Proven:** payments, positions, a loan's interest or trades add up, and nobody had to be asked about the figures (`unproven`, `converted`). A value alone is never called proven
  - **Assumed:** how many categories and types are still Claude's, and what kind of document it took one without figures for. Once somebody corrects one, it no longer counts here
  - **Confirmed or open:** each question with its answer, and who gave it, from the change history
  - **Many at once:** the documents of a day are counted by state. Those that wait or have an open question are always shown, the others on a click, and payments only as a number that links to their statement
  - **Left out:** moves of files, which are on the document's page. Once an import is undone, its details are gone with its figures
- **Change history:** who changed what by hand, and when, in `change_log`. A trigger on each table that people change writes it (`drizzle/0049_change-log.sql`), so no code can forget it, and the app can't write, change or delete an entry.
  - **Who** is `app.actor_id`, which `asUser` sets. For an answer under "To check" or an import taken back, Postgres sees the owner, so `asOwner` is told who it was. It gets null for imports and daily jobs, which aren't noted
  - **Values** before and after are only noted for accounts and what belongs to them, categories, rules, answers and assumptions. Of properties, tenancies, contacts, retirement plans, residences, passwords for PDFs and the import's folders, only the names of the columns are, as people can delete those for good, or not everybody may see them
  - **Left out:** rows that went along with a deleted one, signing in, members, and what is only for oneself
  - **A new table or column** that people change needs the trigger, or a reason in `src/server/db/change-log.test.ts`, which fails otherwise

**Properties** (`src/lib/properties.ts`) are typed in, not imported. What changes over time is a new row with its first day, so that any past day can be worked out.

- **Property:** a flat or one space in an underground garage (`garage`), with its name, country, currency and, if somebody wants, its address. A flat and its space are two properties, as each can have its own value, shares and tenant.
- **Shares** (`property_shares`): who owns which fraction from which day, one in all. Whose: somebody who signs in, somebody named in `co_owners`, of the family or not, or still open. Who isn't of the family counts in no total. A name in `co_owners` that nothing uses anymore is deleted.
- **Value** (`property_values`): the latest one up to a day counts, unchanged. Without one, the value is unknown, never zero.
- **Mortgages** (`mortgage_properties`): one can be for several properties, such as a flat and its space, and a property can have several. The debt is divided among the properties by their values, as no document says how; one without a value takes none of it. They all need the same currency. Each property's part is split by the shares its latest document prints, once `borrower_people` says who each name is, otherwise by ownership. Parts are rounded so that they add up to the cent.
- **Payments** (`payee_properties`, `payment_properties`): somebody assigns them, for all with a payee, also later ones, or for one alone, which counts most. A payment can be for several, such as one rent for a flat and its space: it is divided by the weights typed in, such as the rent of each, to the cent. A row without a property says that it belongs to none. If one of several is deleted, the others take all of it. Claude suggests nothing here. Only payments whose category makes sense can be assigned or marked as a work expense on the page (`canBeOfProperty`, `canBeCompanyExpense`).
- **What is left of the rent** (`src/lib/rent.ts`), worked out on every visit, in the property's currency with each payment's rate of the day: rent, less costs and the interest of its mortgages. It covers the twelve full months up to the latest statement of an account with its payments, as newer ones aren't known. Money that came in without a category, or as other income, counts only once somebody says what it is. Work expenses, transfers, deposits, the purchase and payments for loans don't count: interest comes from the loan's documents, by days if one also covers other months, and divided among the properties like the debt. If two cover the same day, the shorter one counts. The page names the days without a statement, also those noted as an absence, and those without an interest notice.
- **Yearly figures** (`property_years`): additional costs and the renewal fund, typed in from the manager's statement, and for a Swiss property the official tax value and the rental value ("Eigenmietwert") from the tax office. They change no other figure, and the fund is no asset; "Tax figures" lists the last three.
- **Tenancies** (`tenancies`, `src/lib/tenancies.ts`): who rents, from when to when, with phone and e-mail if somebody wants. One can have several properties with the same currency, such as a flat and its space. `rents` has the net rent and additional costs of each from a day on; a new rent is a new row. Earlier tenancies are shown only on a click. Once one is over, "To check" asks whether the deposit and the last settlement are done, and then deletes phone and e-mail; the rest stays as the history. A tenancy without any property left is deleted. The rents change no other figure yet: only payments count.
- **Index rents** (`src/lib/index-rent.ts`): a rent that follows an index has the month its net rent is based on (`rents.index_month`). The page shows the net rent by the latest value, the difference, both values and from when a rise could apply; nothing is stored or changed. Rounded down, as a rent may not rise more than the index. Rules in force on January 1, 2027: § 557b BGB, and Art. 269b OR with Art. 17 VMWG.
- **Price indexes** (`price_indexes`, `src/server/price-indexes.ts`): the Swiss LIK, from the data of the Federal Statistical Office's inflation calculator, and the German VPI, from the Bundesbank. Neither needs an account. A Vercel cron job (`/api/cron/price-indexes`, between 18:00 and 19:00 UTC) asks only while last month's value is missing. Every base of the LIK is kept, and a rent is calculated on the newest one that has its month, which is the one the contract names. The VPI's series is the one with 2020 = 100: with the next base it ends, and the page then stays at its last month until the key in the code is changed.
- **Deposits** (`deposits`): per tenancy what was agreed, where it is, whether the account is in the tenant's name, when it was paid and returned, and the latest known balance, all typed in. It is the tenant's money and counts in no total. The page points out one that wasn't paid, has less than agreed, or wasn't returned after the end.
- **Contacts** (`contacts`): whom to reach about a property, whoever rents it: who manages it, or who finds tenants. Name, phone and e-mail of strangers, so never in logs or for Claude. They stay until somebody deletes them or the property.
- **Documents** (`property_documents`): which filed documents are about a property, such as its contracts, settlements and invoices. Somebody chooses them, as no document says it reliably. One can be about several. The files stay where they are.

**Retirement forecast** (`src/lib/forecast.ts`, `src/server/retirement.ts`): worked out on every visit and not stored, per person, year by year in today's money, and only from what belongs to that person. Its result is what can be spent a month until a chosen age, rounded down to ten francs or euros, with a cautious and an optimistic calculation around it.

- **Typed in** (`retirement_plans`, one row per person): year of birth, ages, spending and its part for health insurance, savings and further income a month, and the state pensions, with their start if it isn't the ordinary one. Spending and savings are suggested from the last twelve months without a missing statement, and the further income from the person's share of what is left of the rents.
- **Assumed** (`forecast_assumptions`, one row for all): inflation, how much health insurance premiums rise, a yearly return for cash, bonds, shares and everything else, and the tax taken once of a capital from retirement money, a Säule 3a included. Without the row, `USUAL_ASSUMPTIONS` count. The two other calculations are a fixed distance away (`RETURN_SPREAD`).
- **Pensions:** the AHV's from 65, thirteen a year, and the German one from its ordinary age, or from the age typed in, rise with prices. One that a document expects stays the same in francs: the amount for the age at retirement or the last printed age before it. An account with such a pension doesn't count with its value, nor does an insurance or a pension fund with a capital its document expects, which is added to the savings when it is paid. If a document expects both, the pension counts unless somebody chooses the capital (`accounts.takes_capital`). A pension already being paid by a fund or an employer is typed in (`paid_pension`) and stays the same in francs too. The form asks for it only once somebody is retired, and then no longer for what they save.
- **Savings:** all other accounts, less debts. A Säule 3a can be used from 60 on. Money is taken from every class alike, so the mix only changes as the classes grow.
- **Left out:** properties and mortgages, accounts whose holder is open, and taxes on pensions. The page says so.

**Tax figures** (`src/lib/taxes.ts`, `src/server/taxes.ts`): worked out on every visit and not stored, per person, year and country, for returns in Switzerland and Germany. Pica collects what it has and names what is missing. It calculates no tax and doesn't say what can be deducted.

- **Residency** (`tax_residencies`): typed in, a row per person from its first day on: country, canton in Switzerland, and whether there is a home in another country too. Pica doesn't judge it; with homes in several countries, or after a move, the page says what to look out for.
- **Returns:** one for each country somebody lived in on a day of the year, and one for each where they own part of a property. Without a residency, none is shown, as it decides what belongs in them. A German return only for a property has just its figures; a Swiss one has all, as all income and wealth set the rate.
- **On December 31,** only for Switzerland: accounts, and the person's part of each loan, divided like a mortgage's debt; one that can't be divided is named instead. In the middle of a statement, the balance is what it started with and the payments up to then. Without a statement for that day, the figure is missing, with the last one known next to it. Retirement money isn't listed. Each depot's securities are listed with their ISIN, units and value, from the same statement.
- **Over the year:** the person's part of each property's rent and costs, also by category, as upkeep counts for taxes and other costs may not, by the shares on each payment's day; the interest of loans, by days as in "What is left of the rent"; income without rent, as it arrived on the accounts, so after deductions; payments for medical costs, insurance and donations.
- **Depots over the year:** purchases, sales, payouts and fees (`tradesOf`), in every whole return, as both countries tax dividends and interest, and Germany also what a sale brought. With income before taxes added up by currency, with and without the Swiss withholding tax apart. What was bought before the first document has no day, and nothing tells if a document is missing; the page says both.
- **Typed in,** only in a Swiss return: the person's part of a property's rental value, tax value and share of the renewal fund, the last two by the shares on December 31.
- **Currency:** each figure stays in its own, as the tax offices have rates of their own. Only a property's payments are converted to its currency.
- **Certificates:** filed ones dated from December 31 up to the next one are listed for everybody, as Pica doesn't know whom they are for. Nothing in them is read.

**Second lock:** Postgres enforces this once more, in case a query forgets it. `asUser` (`src/server/db/client.ts`) runs a transaction as the role `pica_app` for one user. Row-level security shows that role nothing unless the user exists, and lets only the owner add, change or take back anything, except an account's name, type and holder, a bank's website, amortization plans, categories, work expenses, what was found in order among the payments that stand out and their limits, balance alerts, and everything about properties, retirement forecasts and tax residencies. Answers are written as the owner (`asOwner`), after the route has checked that somebody is signed in. It can't read anything about signing in, or make somebody the owner. The lock is against mistakes: foreign code running in the app could still act as anybody in the family.

**The app's user:** the app signs in to Postgres as `pica_web` (`drizzle/0016_web-user.sql`). Of its own it can only do what signing in, uploads, exchange rates and price indexes need; for everything about accounts it becomes `pica_app`. It can't change tables or switch off the lock, not even foreign code in the app can. Only migrations use the owner of the tables. In production Pica connects as nobody else; previews use their own owner, as their data is made up.

## Currencies

Every account keeps its currency; only totals are converted (`src/lib/currency.ts`), to CHF or, if a person chooses so in the profile, EUR.

- **Rates:** the European Central Bank's reference rates: for each working day, what one euro costs in about 30 currencies. Between two others, Pica goes through the euro. The table `exchange_rates` keeps every day from April 1, 2005, the first one with a rate for the renminbi.
- **Daily update:** a Vercel cron job (`vercel.json`) calls `/api/cron/rates` between 16:00 and 17:00 UTC, after the bank has published. It stores the days after the latest stored one, from the file of the last 90 days; the first time, after a longer gap and while earlier days are missing, from the file with the whole history. Cron jobs only run in production.
- **Renminbi** is CNY: the import changes the code RMB to it, as the bank has a rate only for CNY (`currency` in `src/lib/import/statement.ts`).
- **Totals** use the latest day's rates, whatever the day of each balance, and the page shows that day. Each account's balance is rounded to the cent, and totals add up the rounded ones, so that they are the same however the accounts are grouped.
- **Payments found** (`/payments`) and what people gave each other (`/family-balances`) are added up in the same currency, each with the rate of its day or the last one before, and rounded.
- **Without a rate** for one of the currencies, nothing is converted: one sum per currency, as a total that leaves something out would be wrong.

## Data storage

The tables are in `src/server/db/schema.ts`: users, passkeys, sessions, invitations, open passkey requests, readings that wait for their document, the rate limit, exchange rates, price indexes, and what "Family and accounts" describes. Those for groups and `changes` are unused and can be dropped. `withDb` in `src/server/db/client.ts` is the only way to them: a failed query's error quotes its values, so only Postgres's error code gets out.

`release.yml` migrates production on every push to `main`, before a release can deploy (skill `add-migration`), all new migrations or none. Before they are saved, every row that was there is compared with what it was (`.github/tools/migrate/checked.mjs`): a migration that changes, adds or removes any in a table that existed, without a line such as `-- Changes: payments.text`, is undone, as it may be a mistake. Its log has only error codes and the names of tables and columns, no values. What runs next to the production database's address or the Vercel token comes from the small lockfiles in `.github/tools/`, without install scripts.

**Previews** use a Neon project of their own, so nothing of a pull request can reach the family's data. Each pull request has a database there, made from scratch on every push with the made-up family (`scripts/preview-db.ts`). Sign in on `/recover` with the code the job "Preview database" prints; it works once, until the next push. A passkey only works on the deployment it was made on.

## Import

Claude reads account statements and files the originals; Pica checks and stores the figures. Pica has no access to the files.

1. Claude calls `find_inbox`, which answers with the steps to follow and where the inbox is ("The folder" below), lists it with its subfolders and calls `check_inbox`. A file that is already imported, but wasn't moved, gets its place again without being read.
2. It gets the original PDF, not only its text, reads it and calls `submit_reading`, `submit_accounts` if one document lists the payments of several accounts, `submit_holdings` for what a depot or a Säule 3a in funds holds, `submit_value` for what a pension fund or an insurance is worth, `submit_loan` for what is owed on a mortgage or another loan, or `submit_loans` if one document has several. Purchases, sales, payouts and fees of a depot go through `submit_trades`, after the statements. If the opening balance and the payments don't give the closing balance, it is told to read again (one exception: "Rounded card bills" below). So it is if the positions or the interest don't add up ("Holdings", "Trades" and "Loans" below).
3. Otherwise it gets a ticket and sends the PDF to the upload address with `curl`. Pica looks for the account number and every amount in the PDF's text, each at least as often as there are payments of it, and holds the file only in memory.
4. Pica stores the statement and answers with the new name and folder. Claude renames and moves the original and calls `confirm_move`, once for a whole batch.
5. At the end, Claude lists the folders for documents and calls `report_names`. If somebody renamed one in OneDrive, Pica takes over the name, by the file's ID, and gives it again should the file come back into the inbox. The day at the start has to stay, as lists and "Tax figures" go by it. Statements keep the names Pica gives them. The answer doesn't say which files Pica knows.

A document that isn't an account statement goes through `file_document`, which only says where to file it. What Claude can't read, it reports with `set_aside`. So every file ends in one of these places:

| Result | When | Folder |
|---|---|---|
| Filed | It adds up and fits what Pica has | `Banks/Musterbank/Checking account 1234 CHF/2026` |
| Filed, with trades | Purchases, sales, payouts or fees that add up, of a depot Pica knows | `Banks/Musterbank/Securities account 7777 CHF/Documents/2026` |
| Filed, without figures | Any other document whose kind and sender are clear | `Banks/Musterbank/Documents/2026`, or in the folder of its account if the full number is printed; `Taxes/2026`; `Properties/2026` for rental contracts and documents about any property; `Salary/2026`, `Invoices/2026`, `Pensions/2026` for state pensions; otherwise `Documents/<sender>/2026` |
| Duplicate | The same file, or the same period with the same balances | `Duplicates`, with its name unchanged |
| Pending | Can't be read, or nobody can tell what it is; the period differs from or overlaps one Pica has; the balance doesn't go on from the day before; several accounts fit; or trades are of a depot without a statement | `Pending`, with its name unchanged |

Claude isn't told why Pica sets a statement aside, as that would say something about stored figures; the document has the reason, and Claude is told to point to "To check".

- **Recognizing an account** (`src/server/import/store.ts`): by its full number and currency. If the bank prints only the last digits, by those, the bank and the currency; a card and a bank account with the same digits are two accounts, unless one continues the other. An unknown number belongs to an account whose dates and balance it continues, or whose known number is printed with it; that is flagged, as it can be another account's. Of several numbers on a new account's first statement, only its own counts at first, and the others are asked about when they come again. Taking an import back also forgets the numbers that no other statement of the account prints; the last digits still say which account it is. A depot and its cash account are always two accounts, also if the bank gives both the same number; if the depot's value includes cash then, the file waits, as the cash would count twice. If a pension fund or an insurance prints no number at all, by its name, the kind of account, the currency and the holder's printed name, stored as a hash like a number. Anything else is a new account, also flagged, and its holder is open.
- **Account numbers** are only stored as a hash, keyed with `ACCOUNT_NUMBER_KEY`, and their last four digits. An AHV or German social security number is refused, as it is the person's and the same everywhere. In a payment's text and payee, a file's name or the printed name, long numbers keep their last four digits. Only while a reading waits for its document does the file's name stay as it is.
- **Names of files and folders** are English, whatever language the pages have (`src/lib/import/filing.ts`), and come from the account as it was first imported (`file_label`), whatever it is called later. It shows four digits, or six or eight if two accounts would look the same. A statement is named by its last day; if it isn't for one calendar month, quarter or year, its first day follows: `2026-05-04 Musterbank Checking account 1234 CHF Account statement from 2026-03-17.pdf`. One of holdings is a `Portfolio statement`, one of a value a `Pension certificate` or, for a life insurance, a `Insurance statement`, one of a loan a `Interest statement`, all without a first day. Other documents are named by sender and title, with the last four digits of the account they are about if they aren't in its folder; for a property paper or rental contract without a company, the sender is the other person, such as the tenant.
- **Gaps** between statements are fine: the one in between may come later. Until then, the balance after the gap is in question (`gap_before`), because nothing proves it. Somebody is asked only if the missing statement isn't listed under "To check", such as after saying that it doesn't exist.
- **Doubts** (`src/lib/import/proof.ts`): a statement counts, but somebody is asked (`unproven`), if its last day or a balance of zero isn't printed, or if no payment was read though the document has other amounts.
- **Questions that settle themselves** (`src/lib/import/settled.ts`): "To check" leaves a question out while other statements prove the balance, and asks again if one is taken back. After a gap, the next statement has to start with it. If a statement with payments was in doubt, those right before and after have to fit, and not be in doubt themselves. Questions about values, debts and holdings stay, as no other document proves them.
- **Not printed** (`complete` in `src/lib/import/statement.ts`): Claude says so instead of filling it in. The opening balance is then what the payments leave of the closing one; with payments, somebody is asked (`unproven`). Without a first day, a statement starts after the one before, at the earliest with the month if it ends with one, or else with its first payment or on its only day.
- **Only one day:** a statement with the balance of a day and no payments doesn't keep out one for a longer time that has the same balance then.
- **Holdings** (`src/lib/import/holdings.ts`): units times price has to be each value, and all values the printed total. Rounding may explain half of the last printed digit per figure, no more; a whole number of units is exact. Every figure, also units, prices and rates, and every ISIN has to be printed like this in the PDF.
  - **Other currencies:** converted with the printed rate. Without one, with the stored rate of the day: a value up to 1% off counts, but somebody is asked (`converted`); more is refused.
  - **Without a price or a rate,** only the total proves a position, so somebody is asked (`unproven`).
  - **Cash** is a position. If it is on an account with a number of its own, it is shown but doesn't count, as that account has its own statements.
  - **The same day:** the same value is a duplicate, another one waits as pending, also if it is the closing balance of a statement with payments.
  - **Unusual:** somebody is asked if nothing is left, or if the value changed by more than half since the statement before.
- **Trades** (`src/lib/import/trades.ts`): units times price, with accrued interest, fees and taxes, has to be the amount, to the nearest 5 centimes in CHF and about the cent otherwise. Every figure, ISIN and order number, and the depot's number, has to be printed.
  - **Other currencies:** with the printed rate, either way around, or else the stored one as for holdings (`converted`).
  - **Not proven:** somebody is asked once per document (`unproven`) if it has a fee for the depot, or if a price or a day isn't printed. A "no" takes the trades back.
  - **Cost information,** before a trade ("ex ante", an estimate) or for a year ("ex post"), goes through `file_document`: its costs are never read, as they would count next to those of the trades. Claude alone tells it apart.
  - **Filed before without figures:** a purchase, sale or dividend from `file_document` is read again if it is back in the inbox.
- **Values** (`src/lib/import/value.ts`): the vested benefit of a pension fund, the surrender value of a life insurance with its surplus, or the capital so far of a contract for retirement, never a projection or an insured sum. Every figure has to be printed like this in the PDF, but nothing proves that it is the right one. So somebody is always asked, once per document (`unproven`, or `unusual` as for holdings). A pension fund or contract with two balances and everything in between goes through `submit_reading`, one in funds through `submit_holdings`; both can have expected pensions too. What has no value of its own, such as a state pension or insurance only against death, is only filed.
- **Loans** (`src/lib/import/loan.ts`): debt times rate times days, over a year of 360 or 365 days, has to be each part of the interest, and interest, repayment and fees the amount due, both to the nearest 5 centimes in CHF and the cent otherwise. Rounding may explain half of a rate's last printed digit. Every figure, borrower and share has to be printed, and the shares have to be one together. The kind of rate is stored if the document says it: fixed, variable, or following SARON, which has to be printed too, with the margin the bank adds.
  - **The debt** is the one before the repayment the document asks for. That counts once a later document shows it. If the debt isn't the one before, less the repayment due since, somebody is asked (`unexpected_debt`); up to 7 days after the due day, both are fine. If a plan has a payment in between, the debt has to follow the plan instead, with 5 cents of tolerance for each payment that includes interest. A notice's own debt never has the repayment it asks for taken off yet.
  - **Not proven:** somebody is asked (`unproven`) if a rate, its days, the amount due for a repayment, or a day isn't printed, or if the interest isn't for that debt.
  - **Several loans,** such as parts ("Tranchen"), go through `submit_loans` if each has a number of its own. Together they must give the printed totals. Parts without numbers can't be told apart, so their document waits as pending.
  - **With two balances:** a loan's account with two balances and everything in between goes through `submit_reading`.
- **Several accounts in one document:** each is checked like a single one. All of them are imported or none: if one has to wait, so does the document. An account whose statement Pica already has from another document is skipped. The file goes to `Banks/<bank>/Several accounts/<year>`, questions are asked per account (`flags.account_id`), and an undo takes back the whole document.
  - **With payments** (`submit_accounts`): each account needs its own opening and closing balance. An amount in two accounts, such as a transfer between them, has to be printed for each. One between an account and its part on the same day needs to be printed only once.
  - **Parts without a number,** such as savings pots, are accounts of their own, recognized by the number they belong to and their name, stored together as one hash. The name has to be printed and isn't kept. A renamed part looks like a new account. Pots with balances only for all of them together are one part.
- **Rounded card bills** (`src/lib/import/statement.ts`): the total of a card's bill in CHF may differ from the exact sum by rounding to the nearest 5 centimes, if the PDF prints both totals, each besides any payment or opening balance of the same amount. Instead of the exact one, it can print the exact total of each card: then the payments have to give it without those that Claude says it leaves out, such as money paid to the card. Pica stores the rounding as the last payment, "Rundung auf 5 Rappen". If the bill prints the rounding as a line, that is a payment like any other.
- **Missing statements** (`src/lib/import/missing.ts`) are computed on every visit, not stored: the gaps, and what is due since the latest statement, 20 days after its period ends. How long a period is, is learned from the statements there are, for holdings, values and loans from the days between them: most often a month, quarter or year, also from the middle of a month, as for card bills. Without a usual length, one a year is expected. Days on which banks don't book (weekends, December 31) aren't a gap.
- **Connection key:** `npm run connection-key` makes a random key that is valid for 90 days. The key goes into Claude, as a custom connector with the sign-in method "API key" and the header `Authorization: Bearer`; its hash goes into `IMPORT_KEY_HASH`. Its last day is part of the key. A new hash ends the old key.
- **Fast and with few tokens:** each step Claude takes goes through the whole conversation again, and writing down payments is the slowest part.
  - **Batches:** Claude does each step for about ten files at once. With more than about 30, up to four helpers share the files, by account: faster, for about as many tokens (estimated).
  - **`send_files`:** Claude writes each reading to a file and sends it with its PDF (`src/app/api/import/files/`). A script of its own can copy the payments of statements with the same layout, and a wrong reading is corrected instead of written again. The checks are those of the tools and the upload (`readings.ts` and `compare.ts` in `src/server/import/`).
  - **The steps come from `find_inbox`,** not from the connector's instructions: Claude loads those in every conversation, and can keep old ones after a release.
- **Bot check:** Vercel sometimes answers an upload with a web page ("Security Checkpoint"). Claude waits and sends the same again, without trying to get around it.
- **Only from Claude** (`src/server/import/claude-addresses.ts`): in production, the connection takes requests only from the [addresses Anthropic publishes](https://platform.claude.com/docs/en/api/ip-addresses) for connectors, and answers 403 otherwise. All its customers share them, so this only adds to the key. If Anthropic changes them, imports stop until the list is updated. The upload address isn't limited, as Claude sends files from elsewhere; its ticket protects it.
- **Ticket:** random, for one upload within 10 minutes, sent in a header, because addresses end up in Vercel's logs. Until then the reading waits in the table `uploads`; the next import or the daily job deletes it if its document never came. One from `send_files` is for any number of uploads within 60 minutes, for which no reading waits. Each counts for the limit of the key, and it can't do more than the key.
- **The folder** (`src/server/import/folders.ts`): the owner types its path once, as Pica can't look into OneDrive, and Claude hears it at the start of each import, so its prompt needs none. A renamed folder has to be set again; Claude then stops rather than take a similar one. Without a setting, the one in the prompt counts. A dry run can have a folder of its own, such as with copies, which a real import never reads.
- **What the key can tell:** the path of the folder; whether a file, or an account number somebody already has in full, is known, with the folder; whether the numbers of a file's payments were read; and whether a statement fits. After 20 in 24 hours that don't, Pica takes no more, so that nobody can guess balances. All requests with the key together: 3000 in 24 hours, and as many in dry runs.
- **Opening a PDF** (`src/server/import/pdf-reader.mts`) happens in a program of its own, as a file could be made to exploit a flaw in pdf.js. It gets no environment variables, so no keys, at most one password (see below), and Node refuses it all files but pdf.js, the network, other programs and code made from text (`src/server/import/locked-in.ts`). That is a second lock, not a sandbox: it stops JavaScript, not a flaw in Node itself. It is stopped after 30 seconds, and the document is then unreadable. If it doesn't start at all, the upload fails and nothing is set aside.
- **Protected PDFs** (`src/server/import/pdf-passwords.ts`): everybody saves passwords on `/settings/pdf-passwords`, each with what it is for. They are encrypted with `PDF_PASSWORD_KEY`, and no page shows one again.
  - **Two uploads:** Claude calls `open_protected` and sends the file; Pica answers with its text and stores nothing. Then Claude hands in its reading and the original, like any other, and Pica opens it once more.
  - **Every saved password is tried,** at most 20, as nothing says whose file it is before it is open. If none fits, or the file is a scan, it waits as pending.
  - **Who could get at them:** Claude isn't given any. The PDF reader gets one only for a file that needs it, and each is tried in a program of its own. A protected file made to exploit it could put that one into its text, which Claude then reads; the reader has no other way out. Somebody with the import's key could open a protected file they already have.
  - **The original** stays protected in OneDrive.
- **Limits:** 4.5 MB per file, from Vercel; 200 pages and a million characters, as a small file can unpack to far more.
- **Try it:** `npm run sample-documents -- <folder>` writes made-up PDFs: two months, a copy, a rounded card bill, a statement of two accounts and a savings pot, a depot with a purchase and a dividend, a Säule 3a in funds, a pension fund's certificate, a life insurance, a Riester contract, two mortgages, one document with both, and one of each kind that isn't imported.

### Dry run

The owner can try the import with real documents (`src/server/import/dry-run.ts`, `/import`): Claude reads and sends the files as always, Pica checks them with the same code, and nothing is imported, renamed or moved.

- **Pica decides, not Claude:** while a row is in `dry_runs`, every import is a dry run, also a scheduled one, and `/` and `/check` say so to everybody. It never ends by itself, or the next import would be real without anybody noticing.
- **No mix-up halfway:** `find_inbox` answers with a `run`, which every other tool needs, and a ticket belongs to one. If a dry run has started or ended since, the answer is "stop". Should one start in the middle of a step, the step itself refuses to store anything (`importing` in `store.ts`).
- **Claude hears only "noted", "read_again" or "stop",** not where a file would go, so it has no place to move it to. That also keeps a stolen key from guessing balances. Pica can't prevent changes in OneDrive: the page says how to block them in Claude.
- **The report** imports all files again on every visit, in the order they came and on top of what is stored, in one transaction that is always undone (`rehearseAs`). So a statement finds the account and balance of the one before, and every kind is judged like in a real import. A file whose import would fail is shown as such. What Pica can't do yet comes first. The page asks every 10 seconds whether there is something new, only while it is visible and for at most 30 minutes without news, as each question keeps the database awake. The summary to copy has only kinds, reasons and counts (`src/lib/dry-run.ts`).
- **What is kept,** only for the owner, in `dry_run_files`: each file's OneDrive ID and name, and the reading without payments, positions, names or full account numbers. Ending the dry run deletes it; the daily job deletes it after 7 days, while the dry run stays on.
- **No trace:** nothing else is stored, and its requests have a limit of their own. Only numbers in `import_log.id` are skipped, which just sort the log.

## Security headers

`next.config.ts` sends a content security policy, `noindex` and `no-referrer` with every answer.

## Private data check

`scripts/check-private-data.mjs` fails on documents, keys, and account or card numbers with a valid checksum. It runs on commit and in CI. It can't recognize names or amounts, so review what you commit.

## Environment variables

Values live in Vercel and GitHub, never in the repo. Local development needs none (`npm run dev:sample`).

| Variable | Where | Description |
|---|---|---|
| `APP_DATABASE_URL` | Vercel, for production | Postgres for the app: the pooled address with the user `pica_web`, see [Database user](#database-user). A change needs a new deployment |
| `DATABASE_URL` (secret) | GitHub, in the environment `Release` | Postgres for migrations: the unpooled address with the owner of the tables. Never in Vercel, where the app could read it |
| `PREVIEW_DATABASE_URL` (secret) | GitHub | The unpooled address of the Postgres for previews, never the one with the family's data |
| `SETUP_CODE` | Vercel | Lets the first person sign up. Make one with `openssl rand -hex 16`; delete it after |
| `APP_URL` | Vercel, GitHub (variable); optional | Public address, such as `https://pica.example`. In Vercel only needed if the project has several addresses, as Vercel then picks the shortest. In GitHub it turns on the daily health check |
| `OPERATOR_NAME` | Vercel; optional | Who runs the installation, shown on the legal page. Read when the app is built, so a change needs a new deployment |
| `IMPORT_KEY_HASH` | Vercel; optional | Hash of the connection key. Without it the import is off. A change needs a new deployment |
| `PDF_PASSWORD_KEY` | Vercel; optional | Encrypts the saved passwords of protected PDFs. Without it none can be saved. Make one with `openssl rand -hex 32`. With a new one, the passwords have to be typed in again. A change needs a new deployment |
| `CRON_SECRET` | Vercel, for production; needed for exchange rates, price indexes and the classes of securities | Lets only Vercel start the daily jobs. Make one with `openssl rand -hex 32`. A change needs a new deployment |
| `ACCOUNT_NUMBER_KEY` | Vercel; needed for the import | Makes the stored hashes of account numbers and of payments' numbers. Make one with `openssl rand -hex 32` and never change it: Pica would no longer recognize the accounts |
| `VERCEL_TOKEN` (secret), `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (variables) | GitHub: the token in the environments `Production` and `Preview` | Deployments from GitHub Actions. `VERCEL_ORG_ID` is the team ID (`team_…`) |
| `RELEASE_APP_PRIVATE_KEY` (secret), `RELEASE_APP_ID` (variable) | GitHub: the key in the environment `Release` | The GitHub App for release-please, so the release PR's checks run without approval |
| `CLAUDE_CODE_OAUTH_TOKEN` (secret) | GitHub; optional | Claude's reviews and `@claude` in pull requests |

## Database user

Migrations make `pica_web`, but nobody can sign in with it until it has a password. Once per installation, in Neon's production project, as the user the migrations run with:

1. **SQL Editor:** `ALTER ROLE pica_web PASSWORD '<temporary password>'`, as Neon can only replace a password. Any will do, with at least 12 characters, upper and lower case, a digit and a symbol: nobody can sign in with it yet.
2. **Roles,** under "Postgres database" in the sidebar, with the production branch chosen: reset the password of `pica_web`. Neon makes a new one that is in no query history.
3. **SQL Editor:** `ALTER ROLE pica_web LOGIN`.
4. **Connect:** choose `pica_web` and the pooled connection, and store the address in Vercel as `APP_DATABASE_URL`, for production only and sensitive.
5. **After the next deployment works,** disconnect the Neon database from the Vercel project, without deleting it. The variables of the integration go with it: they have the owner's address, and keys nobody uses.

If the address leaks, repeat steps 2 and 4, and deploy. For every other key, see [EMERGENCY.md](EMERGENCY.md).

## Settings of the services

Set by hand for now, listed here so that they can move to Pulumi.

- **Vercel project:** Next.js preset, Node.js 26, functions in `fra1`, no Git integration (GitHub Actions deploys), Vercel Authentication on everything except the production address.
- **Neon:** two projects in Frankfurt, one for production and one for previews. Neither is connected to the Vercel project, as the integration would give the app the owner's address.
- **GitHub repository:** squash merges only, with the PR title as the commit title; branches deleted after merging; secret scanning with push protection, Dependabot alerts and updates, private vulnerability reporting, CodeQL default setup; the default Actions token is read-only.
- **GitHub environments:** `Production` and `Preview` wait for the owner's approval; `Release` doesn't. `Production` and `Release` only accept the branch `main`. A secret that reaches real data or deploys is stored in one of them, never for the whole repository: a workflow changed on any branch could read it there.
- **Rules for `main`:** changes only by PR, signed commits, resolved review threads, no force pushes; the checks `conventional-title`, `ci`, `e2e` and `Actions lockfile` must pass.
