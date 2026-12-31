# Roadmap

What comes next for Pica, with the decisions a later change needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap".

## First version

1. **Try the import on a schedule:** by hand it works (see "Import"). Still open: does the routine start by itself, and how much of the plan's allowance does it use?
2. **Drop what is unused** since 0.4.0, once that version is live: the tables for groups, people, holders and changes, `accounts.visibility` and `invitations.group_id`.
3. **Import and balances,** one pull request each:
   - Tables: documents, statements, payments, account numbers, and what to check
   - The import stores statements, recognizes accounts, duplicates and gaps, and Claude confirms each move
   - Pages: balances, payments, "please check", and undoing a statement
   - Everything marked "Before real documents" below, and the security review. Only then real documents
4. **Spending:** by category, month, year and person; search; unusually high and double payments.
5. **Assets and debts:** holdings, mortgages, loans, tax certificates.
6. **Small and useful:** transfers between own accounts, exchange rates and a total in the main currency, missing documents, removing a member (only who set Pica up).

## Decisions

### Import

- **Only Claude reaches the family's storage.** Pica has no access to OneDrive. Originals are renamed and moved, never deleted.
- **Claude sends each file with its reading.** Pica reads the amounts in the file itself, compares them, and discards its copy.
- **A Claude routine can do it** (tried on December 31, 2026, with made-up files): the Microsoft 365 connector gives the original file, unchanged, also a locked one; renaming, moving and the upload needed no approval. The connector refuses a file that isn't really a PDF, so that one never reaches Pica.
- **PDF text is read with pdf.js.** On test files it found every amount.
- **File upload:** a connection can't carry a PDF, so Pica gives out a ticket for the upload. With the database it becomes single-use, and Claude confirms each move. Vercel's limit is 4.5 MB per request; sending in parts can wait.
- **Protected PDFs:** a member enters the password in Pica's settings, per bank. It is stored encrypted, with the key in an environment variable. Pica unlocks the file in memory and gives Claude only its text. Without the right password, or if it is a scan, the file waits as pending.
- **Results:** what adds up is imported at once. What stands out is imported and flagged, with a reason and a recommendation. Only what can't be processed goes to the pending folder.
- **After each run the inbox is empty:** every file is filed, a duplicate, or pending with one sentence on what to do. The trial leaves everything but PDFs where it is.
  - Photos of documents (JPG, PNG, HEIC): read like a scan, imported and flagged if the sums prove themselves
  - Excel and CSV: pending, with the request for the PDF, as anyone can change their figures
  - Unknown kinds of documents and anything else: pending. Hidden system files are ignored
- **Sums that don't add up are never accepted.** This can't be switched off.

### Connection to Claude

- **MCP, for imports only:** it can hand in documents and confirm moves. It can't show balances or payments, change settings or invite people.
- **A connection key instead of OAuth:** long and random, shown once, stored as a hash, valid for a limited time and removable with one tap. A complete sign-in service would be more code to keep safe than one connection needs.
- **Also only from Anthropic's published addresses,** once real documents go in. Its customers share them, so this only adds to the key. Whether uploads from a routine come from them too is still open.
- **The user's own Claude subscription:** Pica holds no AI key and calls no AI service.

### Names and IDs

- **Files:** known by their OneDrive ID, and by their fingerprint if that is lost, for example after a move to another storage. Name and folder can change at any time.
- **Categories, account and document types:** a fixed key such as `cash_account`, shown in each person's language.
- **Names people choose,** such as an account's: text on a record with an ID, the same in every language.
- **An account is recognized** by a keyed fingerprint of its full number, never by its last digits. It can have several, as banks print an IBAN or an older number: a statement with an unknown number that continues a known account's dates and balance belongs to it. If a document shows only the last digits and several accounts fit, a person is asked.
- **File and folder names** have only one language, German. Pica makes them from keys and IDs, never the other way round: `Banken/Musterbank/Anna/Sparkonto 1234 CHF/2026` and `2026-11-30 Musterbank Sparkonto 1234 CHF Kontoauszug.pdf`. An account keeps the wording it started with. It shows four digits, or six or eight if two accounts would look the same.

### Family and privacy

- **Pica is made for one family,** not for any: no groups, private or joint accounts, roles, change log, own rules or dashboards, other storages or other AI assistants. Whoever hosts it sees everything anyway. Others can copy and adapt it.

- **The security review is repeated** whenever sign-in, access or the import changes.
- **Before real documents, an emergency plan:** how to take Pica offline, sign everyone out and replace every key within minutes, tried once.
- **Before real documents, migrations:** `release.yml` first tries them on a short-lived copy of production, never used for a preview. A failed one may only log Postgres's error code: the logs are public, and its messages can quote stored values.
- **Before real documents, a database user with few rights:** the app connects as the owner of the tables and steps down only for accounts (`asUser`). It should sign in as a user who can't change tables or skip the lock; only migrations keep the owner.
- **Before real documents:** the security review also decides whether PDFs are opened apart from the app: today a file made to exploit a flaw in pdf.js would run where the database's address is.
- **Before real documents:** the security review also decides whether adding a passkey, inviting somebody or a new recovery code should ask for the passkey again.
- **Importing:** the one connection key belongs to who set Pica up, so what comes in with it is theirs to change, whatever name a document has. Pica warns before the key expires.
- **Holders are chosen by hand,** once per account. The name printed on the statement is shown next to it. Until somebody has joined, their accounts stay open.
- **Each statement keeps** who imported it, and each payment its statement, so that one can be undone.
- **Never stored:** the PDF, and a full account number. Numbers in the bank's text of a payment are shortened first.
- **Accounts aren't added by hand.** They come from the import, or from a one-time takeover of older data.
- **Money is `numeric` in Postgres and decimal in code,** never a JavaScript number.

## Later

- **Invoices:** read them, match them with payments and use them for the category.
- **Notifications:** in the app and on the phone, without names or amounts.
- **More data:** dividends and gains, term deposits, pensions, insurance, property, a business as separate accounts.
- **More views:** income, assets by class, tax overview per person and year.
- **Ideas:** recurring costs, forecast, monthly summary, emergency folder, contract deadlines, budgets.
- **Last:** ask Claude about your figures, through a second, read-only connection that is off by default.
