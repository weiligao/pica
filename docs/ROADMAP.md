# Roadmap

Only what is planned, with the decisions a later change needs. What is done is in [ARCHITECTURE.md](ARCHITECTURE.md).

## First version

1. **Try the import connection:** it is built (ARCHITECTURE "Import"). To find out with made-up documents: does a scheduled Claude routine get a PDF from OneDrive as a file it can upload, not only its text, and does it hand it in, rename and move it with nobody present? How much of the plan's allowance does it use?
2. **Sign-in and database:** passkeys, invitations, groups, people, accounts, settings, change log, a made-up sample family.
3. **Import and balances:** checks, sorting, transfers, exchange rates; pages for the overview, "please check", documents, missing documents and settings. A security review comes before any real document.
4. **Spending:** by category, month, year and person; search; unusually high and double payments.
5. **Assets and debts:** holdings, mortgages, loans, tax certificates.

## Decisions

### Import

- **Only Claude reaches the family's storage.** Pica has no access to OneDrive. Originals are renamed and moved, never deleted.
- **Claude sends each file with its reading.** Pica reads the amounts in the file itself, compares them, and discards its copy.
- **PDF text is read with pdf.js.** On test files it found every amount.
- **File upload:** a connection can't carry a PDF, so Pica gives out a ticket for the upload. With the database it becomes single-use, and Claude confirms each move. Vercel's limit is 4.5 MB per request; sending in parts can wait.
- **Protected PDFs:** a member enters the password in Pica's settings, per bank. It is stored encrypted, with the key in an environment variable. Pica unlocks the file in memory and gives Claude only its text. Without the right password, or if it is a scan, the file waits as pending.
- **Results:** what adds up is imported at once. What stands out is imported and flagged, with a reason and a recommendation. Only what can't be processed goes to the pending folder.
- **Sums that don't add up are never accepted.** This can't be switched off.

### Connection to Claude

- **MCP, for imports only:** it can hand in documents and confirm moves. It can't show balances or payments, change settings or invite people.
- **A connection key instead of OAuth:** long and random, shown once, stored as a hash, valid for a limited time and removable with one tap. A complete sign-in service would be more code to keep safe than one connection needs.
- **Also only from Anthropic's published addresses,** once real documents go in. Its customers share them, so this only adds to the key. Whether uploads from a routine come from them too is still open.
- **The user's own Claude subscription:** Pica holds no AI key and calls no AI service.

### People and privacy

- **Passkeys only, by invitation only.** The first user signs up with a one-time setup code from the environment.
- **Accounts are shared or private.** A private one is visible to the user who imported it and to its holders, and appears nowhere else, also not in totals. All reading goes through one module that takes the signed-in user.
- **Joint accounts exist once.** A second import of the same statement is a duplicate.
- **Previews use the sample family,** never a copy of production.
- **Money is `numeric` in Postgres and decimal in code,** never a JavaScript number.

## Later

- **Invoices:** read them, match them with payments and use them for the category.
- **Notifications** on the phone, without names or amounts.
- **More data:** dividends and gains, term deposits, pensions, insurance, property, a business as separate accounts.
- **More views:** income, assets by class, tax overview per person and year.
- **Easier to host:** guided setup, Docker, Pulumi, demo with the sample family, export and delete all data.
- **For groups:** roles, Google sign-in, own categories, own naming of files and folders, more languages (English first).
- **Ideas:** recurring costs, forecast, monthly summary, emergency folder, contract deadlines, budgets, other storage than OneDrive.
- **Last:** ask Claude about your figures, through a second, read-only connection that is off by default.
