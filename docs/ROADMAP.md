# Roadmap

What comes next for Pica, with the decisions a later change needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap".

## First version

1. **Try the import on a schedule:** by hand it works (see "Import"). Still open: does the routine start by itself, and how much of the plan's allowance does it use?
2. **People and accounts,** one pull request each:
   - Removing a member, who invited whom, and a notice when somebody joins. No two members of a group with the same name
   - People without a sign-in; an invitation can be for one of them, or they are merged with a member later. That only changes holders. Pica then suggests handing their accounts over
   - Handing over an account: who manages it offers it, the other person sees it first and accepts. The change log starts anew, and the old manager only sees the account if it is shared
   - Settings: main currency, and whether new accounts start shared or private, asked when joining. Others come with the rule that uses them. The change log only covers accounts so far: decide here whether it becomes general or settings and rules get their own
   - Leaving the group, and deleting oneself
3. **Import and balances:** checks, sorting, transfers, exchange rates; pages for the overview, "please check", documents, missing documents and settings. A security review comes before any real document.
4. **Spending:** by category, month, year and person; search; unusually high and double payments.
5. **Assets and debts:** holdings, mortgages, loans, tax certificates.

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

- **Files:** known by the storage they are in (OneDrive is the first) and their ID there, and by their fingerprint if that is lost. Name and folder can change at any time.
- **Categories, account and document types:** a fixed key such as `cash_account`, shown in each person's language.
- **Names people choose,** such as an account's: text on a record with an ID, the same in every language.
- **An account is recognized** by a keyed fingerprint of its full number, never by its last digits. It can have several, as banks print an IBAN or an older number: a statement with an unknown number that continues a known account's dates and balance belongs to it. If a document shows only the last digits and several accounts fit, a person is asked.
- **File and folder names** have only one language, a setting of the inbox's user. Pica makes them from keys and IDs, never the other way round: `Banken/Musterbank/Anna/Sparkonto 1234 CHF/2026` and `2026-11-30 Musterbank Sparkonto 1234 CHF Kontoauszug.pdf`. An account keeps the wording it started with. It shows four digits, or six or eight if two accounts in an inbox would look the same.

### People and privacy

- **The security review is repeated** whenever sign-in, access or the import changes.
- **Before real documents, an emergency plan:** how to take Pica offline, sign everyone out and replace every key within minutes, tried once.
- **Before real documents, migrations:** `release.yml` first tries them on a short-lived copy of production, never used for a preview. A failed one may only log Postgres's error code: the logs are public, and its messages can quote stored values.
- **Before real documents, a database user with few rights:** the app connects as the owner of the tables and steps down only for accounts (`asUser`). It should sign in as a user who can't change tables or skip the lock; only migrations keep the owner.
- **Before real documents:** the security review also decides whether PDFs are opened apart from the app: today a file made to exploit a flaw in pdf.js would run where the database's address is.
- **Before real documents:** the security review also decides whether adding a passkey, inviting somebody or a new recovery code should ask for the passkey again.
- **Accounts are shared or private.** A private one is visible only to who manages it, and leaves no trace for others: not in totals, transfers, learned payees, missing documents or "already imported". Before sharing, Pica says that past payments become visible too. All reading goes through one module that takes the signed-in user.
- **Importing gives no access.** Who manages a new account is decided by the connection key it came with, never by the document: a name can be wrong, and a statement can be somebody else's. Pica compares a document only with accounts the importer manages, so two people can each have the same bank account.
- **Two accounts can be combined** if both managers agree; then both manage it. Each statement keeps who imported it, so that it can be split again. If one of two such accounts is visible to the other's manager, Pica points it out and counts it once in totals.
- **Adding without seeing:** who manages an account can let another member's import add statements to it.
- **Holders are suggested** from the name on the statement. Whoever manages the account confirms; without a name or with several matches, Pica asks.
- **Accounts aren't added by hand.** They come from the import, or from a one-time takeover of older data.
- **Who deletes themselves** deletes their accounts with all figures, after a warning. Before that, Pica offers to hand accounts over. Who leaves the group takes their accounts along.
- **Money is `numeric` in Postgres and decimal in code,** never a JavaScript number.

### Own rules, notifications and dashboards

Planned for later (see "Later"), but the figures, flags and pages of steps 3 to 5 have to allow for them:

- **One list of fields:** each figure that can be checked or shown, such as a balance or the spending in a category, has a fixed key, a type and a unit. Rules and dashboards choose from this list, so a new figure is available to both.
- **Rules are data:** Pica's own rules and a person's have the same form (field, filter, comparison, limit) and give the same kind of flag. A person's rules only add to Pica's; none can switch off the check of the sums.
- **Only what the person may see:** rules, notifications and dashboards read as the person they belong to, through the same module as every page.
- **A notification is a stored record** with an ID, the rule it came from and whether it was read. The app, the phone and an AI agent are only ways to deliver it.

### Hosting and AI assistant

Pica is to run anywhere, in any cloud or on a server at home, and with any AI assistant. Vercel, Neon and Claude are the first examples, not requirements. For every change until then: no feature may depend on one of them alone, and where they differ, a setting decides.

- **Tied to Vercel today:** the rate limit trusts `x-forwarded-for`, which only a known proxy may set; `release.yml` runs the migrations, which a container has to do itself when it starts; `OPERATOR_NAME` is read at build time, so a finished image can't use it; the privacy page names Vercel, Neon and Claude.
- **Passkeys need a domain name and HTTPS,** also at home: an IP address isn't enough. The guided setup has to solve this for people without technical knowledge.
- **An assistant needs** an MCP client that sends the connection key, access to the folder with the documents, and a way to send a file to the upload address. One in the cloud also has to reach Pica over the internet; one at home doesn't.
- **Each connection is a record** of one person and one assistant, with its own key and expiry. Today one key in an environment variable serves the whole installation; this comes before the real import, as the key decides who manages an account. Making a key asks for the passkey again. Pica shows when each was last used, warns before it expires, and can undo everything imported with one.
- **The limit to Anthropic's addresses** (see "Connection to Claude") is then a setting per connection.
- **The database user has to be allowed to create a role,** for the lock on accounts. Docker's default user is; the setup guide has to say so for other servers.

## Later

- **Host it anywhere:** a Docker image, and a Compose file that starts Pica and its database with one command, with a guide for people without technical knowledge.
- **Any AI assistant:** the instructions cover Claude, another cloud assistant and one you host yourself, and say for each who gets to read the documents.
- **Own rules:** besides Pica's, for any field in the list, such as a prompt when a limit is crossed.
- **Own dashboards:** besides the predefined one, put together by dragging fields: pivot tables as in Excel, and diagrams. Also usable with the keyboard and on a phone.
- **Invoices:** read them, match them with payments and use them for the category.
- **Notifications:** each person sets which rules notify them.
  - In the app
  - On the phone, without names or amounts
  - Through an AI agent, which asks for new ones over MCP and passes them on. The import connection can't show figures, so this needs the read-only connection under "Last", or one for notifications only. Still open: which, and whether they hold names or amounts
- **More data:** dividends and gains, term deposits, pensions, insurance, property, a business as separate accounts.
- **More views:** income, assets by class, tax overview per person and year.
- **Easier to host:** guided setup, Pulumi, demo with the sample family, export and delete all data.
- **For groups:** roles, Google sign-in, own categories, own naming of files and folders, more languages (English first).
- **Ideas:** recurring costs, forecast, monthly summary, emergency folder, contract deadlines, budgets, other storage than OneDrive.
- **Last:** ask Claude about your figures, through a second, read-only connection that is off by default.
