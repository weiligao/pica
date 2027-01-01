# Roadmap

What comes next for Pica, with the decisions a later change needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap".

## First version

1. **Try the import on a schedule:** by hand it works (see "Import"). Still open: does the routine start by itself, and how much of the plan's allowance does it use?
2. **Drop what is unused** since 0.4.0, once that version is live: the tables for groups, people, holders and changes, `accounts.user_id`, `accounts.visibility` and `invitations.group_id`.
3. **Real documents:** first everything marked "Before real documents" below, and the security review.
4. **Payments:** a filter by category, in the section "Filter" like the others; transfers between own accounts.
5. **Dashboards:** how the family's assets are spread; money in and out per month for cash accounts; money between family members.
6. **Suspicious payments,** under "Prüfen": unusually high, to somebody unknown, paid twice, or a regular one that didn't come.
7. **More kinds of assets and debts,** each with a view that suits it: investments, mortgages and loans, time deposits, savings, pension funds.

## Decisions

### Import

- **Only Claude reaches the family's storage.** Pica has no access to OneDrive. Originals are renamed and moved, never deleted.
- **Claude sends each file with its reading.** Pica reads the amounts in the file itself, compares them, and discards its copy.
- **A Claude routine can do it** (tried on December 31, 2026, with made-up files): the Microsoft 365 connector gives the original file, unchanged, also a locked one; renaming, moving and the upload needed no approval. The connector refuses a file that isn't really a PDF, so that one never reaches Pica.
- **PDF text is read with pdf.js.** On test files it found every amount.
- **File upload:** Vercel's limit is 4.5 MB per request; sending in parts can wait.
- **Results:** what adds up is imported at once. What stands out is imported and flagged, with a reason and a recommendation. Only what can't be processed goes to the pending folder.
- **After each run the inbox is empty:** every file is filed, a duplicate, or pending with one sentence on what to do.
  - Photos of documents (JPG, PNG, HEIC): read like a scan, imported and flagged if the sums prove themselves
  - Excel and CSV: pending, with the request for the PDF, as anyone can change their figures
  - Other documents: filed without reading a figure. Once Pica can use a kind, such as tax certificates, Claude reads the filed ones again
  - What nobody can tell the kind or sender of: pending. Hidden system files are ignored
- **Sums that don't add up are never accepted.** This can't be switched off. A card bill's rounding counts only if the document prints both totals.
- **Rounded card bills:** tried only with a made-up one. To check with the first real ones: whether both totals are printed, and whether the next bill starts from the rounded total. If it starts from the exact one, it waits as pending.

### Connection to Claude

- **MCP, for imports only:** it can hand in documents and confirm moves. It can't show balances or payments, change settings or invite people.
- **A connection key instead of OAuth:** long and random, shown once, stored as a hash, valid for a limited time and removable with one tap. A complete sign-in service would be more code to keep safe than one connection needs.
- **Also only from Anthropic's published addresses,** once real documents go in. Its customers share them, so this only adds to the key. Whether uploads from a routine come from them too is still open.
- **The user's own Claude subscription:** Pica holds no AI key and calls no AI service.

### Currencies

- **Amounts over time,** such as money in and out per month: each with the rate of its day, or of the last working day before it. The rates since December 31, 2024 are stored.
- **Vercel Schedules** replaces cron jobs, which Vercel calls legacy since December 2026. It was still in beta on January 1, 2027, and a deployment that uses it fails unless the team has it. Once it is open to all, the job can move without a secret: a function only Vercel can call.

### Names and IDs

- **Files:** known by their OneDrive ID, and by their fingerprint if that is lost, for example after a move to another storage. Name and folder can change at any time.
- **Links to OneDrive:** built by Pica from the file's ID, not taken from Claude. Still to try with a real file.
- **Categories, account and document types:** a fixed key such as `cash_account`, shown in each person's language.
- **Names people choose,** such as an account's: text on a record with an ID, the same in every language.
- **Several accounts in one document:** pending for now, as it can only be filed in one place. To decide with the first real one.
- **File and folder names** have only one language, German, and no holder: that is open when an account's first statement is filed, and files don't move again.

### Family and privacy

- **Pica is made for one family,** not for any: no groups, private or joint accounts, roles, rules or dashboards to put together oneself, other storages or other AI assistants. Whoever hosts it sees everything anyway. Others can copy and adapt it.

- **The menu** is full. "Prüfen" is reached from the overview, "Familie" from the profile.
- **The security review is repeated** whenever sign-in, access or the import changes.
- **Before real documents, empty the import's tables** once, by a migration: the made-up documents tried in production are in them, and the import log can't be deleted otherwise.
- **Before real documents, an emergency plan:** how to take Pica offline, sign everyone out and replace every key within minutes, tried once.
- **Before real documents, migrations:** `release.yml` first tries them on a short-lived copy of production, never used for a preview. A failed one may only log Postgres's error code: the logs are public, and its messages can quote stored values.
- **Before real documents, a database user with few rights:** the app connects as the owner of the tables and steps down only for accounts (`asUser`). It should sign in as a user who can't change tables or skip the lock; only migrations keep the owner. Besides signing in, that user needs to read and add `exchange_rates`, and to read and change `users.totals_currency`.
- **Before real documents, remove variables nobody uses:** the Neon integration also sets keys for storage and an AI service in Vercel.
- **Before real documents:** the security review also decides whether PDFs are opened apart from the app: today a file made to exploit a flaw in pdf.js would run where the database's address is.
- **Later, inline scripts:** the content security policy still allows them (`'unsafe-inline'`), as Next.js needs them for pages it builds in advance. Pica never shows stored text as HTML, so this is only a second lock.
- **Importing:** only the owner imports, with the one connection key. Pica warns before the key expires.
- **Holders are chosen by hand,** once per account. The name printed on the statement is shown next to it. Until somebody has joined, their accounts stay open.
- **Each payment keeps** its statement, so that one can be undone.
- **Never stored:** the PDF, and a full account number. Numbers in the bank's text of a payment are shortened first.
- **Accounts aren't added by hand.** They come from the import, or from a one-time takeover of older data.
- **Money is `numeric` in Postgres and decimal in code,** never a JavaScript number.

## Later

- **Other documents:** salary slips, tax certificates, invoices and contracts, in the same list and log as statements. What is missing stays in one place, "Prüfen": a salary slip if a salary came without one, a tax certificate after the end of the year, an invoice only where it is needed, such as for medical costs or taxes.
- **Invoices:** read them, match them with payments and use them for the category. Group them, for example to see what one vacation cost.
- **New categories:** if none fits, Claude proposes a name during the import, kept with the payment. "Prüfen" lists the proposals, each with its number of payments, to accept or decline; accepting one also sorts those payments. An accepted category is a record with an ID, as people chose its name; the built-in ones keep their keys. Payments imported before have no proposal.
- **Protected PDFs** wait as pending for now. Later, a member enters the password in Pica's settings, per bank. It is stored encrypted, with the key in an environment variable. Pica unlocks the file in memory and gives Claude only its text. Without the right password, or if it is a scan, the file waits as pending.
- **A longer statement over months Pica already has,** such as a yearly one, overlaps and waits as pending. If its balances match, file it without counting anything twice.
- **Closed accounts:** "Konto ist aufgelöst" only at a balance of zero; the account is then hidden under "Aufgelöste Konten", never deleted. Otherwise Pica asks for the final statement.
- **Contracts and regular invoices:** derive regular payments from them, and a forecast.
- **Taxes:** everything for the tax return in one place, per person and year.
- **Property:** an estimate of its value from current market prices, which counts towards the assets. To decide: where prices come from.
- **Notifications:** in the app and on the phone, without names or amounts.
- **More data:** dividends and gains, insurance, a business as separate accounts.
- **Languages:** English and Simplified Chinese besides German, chosen by each person. The privacy and legal pages stay in German.
- **Change history:** who changed what and when: account details, answers under "Prüfen", imports taken back. Best before the others join, as earlier changes can't be reconstructed.
- **Profile pictures** for each person.
- **Pin and hide accounts:** pinned ones come first; closed or unwanted ones are hidden, but can be shown again. A hidden account still counts in the totals, so that none is too low unnoticed.
- **Ideas:** monthly summary, emergency folder, contract deadlines, budgets.
- **Last:** ask Claude about your figures, through a second, read-only connection that is off by default.
