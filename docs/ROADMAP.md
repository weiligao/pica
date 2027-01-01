# Roadmap

What comes next for Pica, with the decisions a later change needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap".

## First version

1. **Try the import on a schedule:** by hand it works (see "Import"). Still open: does the routine start by itself, and how much of the plan's allowance does it use?
2. **Drop what is unused** since 0.4.0, once that version is live: the tables for groups, people, holders and changes, `accounts.user_id`, `accounts.visibility` and `invitations.group_id`.
3. **Real documents:** first everything marked "Before real documents" below, and the security review.
   - Also first, a dry run ("Dry run of the import" below)
4. **Money between family members:** the transfers are on `/family-balances`; what is still missing is "Family balances" under "Later".
5. **Suspicious payments,** under "Prüfen": unusually high, to somebody unknown, paid twice, or a regular one that didn't come.
6. **More kinds of assets and debts,** each with a view that suits it, as decided under "Investments, debts and pension funds". One PR each, in this order:
   1. Mortgages and loans
   2. Time deposits: interest rate and end date. Their statements can already be imported, like those of savings accounts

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

### Dry run of the import

Designed on January 1, 2027, to try the import with real documents before the first real one. Claude reads them and sends the files as always, Pica checks everything, and nothing is imported, renamed or moved. To build after the separate document types, and before the security review, which has to cover it.

- **Pica decides, not Claude:** the owner starts and ends a dry run under "Prüfen". Until then every import is one, also a scheduled one, and a banner says so. It never ends by itself, as the next import would then be real without anybody noticing.
- **No mix-up halfway:** `check_inbox` answers with the `run`, and every other tool needs it, as does the ticket. If a dry run was started or ended since, the answer is "stop". Otherwise the tools, their instructions and the checks are the same, as a separate set would test something else.
- **Claude isn't told where a file goes:** in a dry run it hears only "noted", "read_again" or "stop", so it has no place to move a file to. That also keeps a stolen key from guessing balances without the limit on statements that don't fit. `confirm_move` answers "stop". What Claude does in OneDrive, Pica can't prevent, so the steps next to the button (`Explained`) say how to: in Claude's [connectors](https://claude.ai/customize/connectors/yours), Microsoft 365, "Tool permissions", set every tool that changes files to "Blocked", and back afterwards. "Needs approval" isn't enough, as Claude's mode "Auto" can skip the question ([Claude's docs](https://claude.com/docs/connectors/microsoft/365.md), January 1, 2027).
- **The report is in Pica** (Weili decided so on January 1, 2027), only for the owner. Per file: kind, account and whether it is new, period, balances, number of payments, whether the sums and the printed figures match, what "Prüfen" would ask, and its name and folder, or why it would wait. Files Claude hasn't handed in are listed too.
- **What Pica lacks** comes first in the report, as that is what the dry run is for: documents filed as `letter` or set aside, each with Claude's short title, so that missing kinds show; and files that had to be read again, with Pica's reason, so that wrong rules show. `set_aside` gets an optional title for that. A summary to copy has only kinds, reasons and counts, no names or amounts, so that it can go into a conversation about Pica's code.
- **Statements that build on each other:** for the report, Pica imports all files of the run again, in the order they came, with the code of the real import and on top of what is stored, in one transaction that is always rolled back. So the second statement finds the account and balance of the first, a copy is a duplicate, and mortgages or other new kinds work without code of their own. `importStatement`, `fileOther` and `setAside` need a version that takes the transaction.
- **Kept until the dry run ends:** two new tables, `dry_runs` and `dry_run_files`, which nothing else reads. Per file: its OneDrive ID, name, fingerprint and the reading without payments, positions or full account numbers. Ending deletes all of it; after 7 days the daily job deletes the files' rows, while the dry run stays on. As today, a whole reading waits up to 10 minutes in `uploads` for its document, and the PDF is only in memory. The daily job also deletes expired readings, which today wait for the next import. Neon's history keeps deleted rows for as long as it is set to.
- **No trace in the real import:** no document, log entry, question or account is left, and requests count under a limit of their own. Only numbers in `import_log.id` are skipped, which only sort the log. A test compares every other table before and after.
- **What it can't show:** pages and charts with the real figures, and whether renaming and moving work.
- **To measure when building:** how long the report takes for 200 files, as it holds the import's lock. If too long for a page, it is made once and kept with the run.

### Connection to Claude

- **MCP, for imports only:** it can hand in documents and confirm moves. It can't show balances or payments, change settings or invite people.
- **A connection key instead of OAuth:** long and random, shown once, stored as a hash, valid for a limited time and removable with one tap. A complete sign-in service would be more code to keep safe than one connection needs.
- **Also only from Anthropic's published addresses,** once real documents go in. Its customers share them, so this only adds to the key. Whether uploads from a routine come from them too is still open.
- **The user's own Claude subscription:** Pica holds no AI key and calls no AI service.

### Currencies

- **Amounts over time,** such as balances: each with the rate of its day, or of the last working day before it. The rates since December 31, 2024 are stored.
- **Transfers between two currencies** aren't recognized yet, as the amounts differ. To decide with real ones: how far the bank's rate may be from that of the day.
- **Vercel Schedules** replaces cron jobs, which Vercel calls legacy since December 2026. It was still in beta on January 1, 2027, and a deployment that uses it fails unless the team has it. Once it is open to all, the job can move without a secret: a function only Vercel can call.

### Investments, debts and pension funds

Decided on January 1, 2027, without real documents: try one of each kind before building its part. Depots, pillar 3a accounts in funds, pension funds from work, life insurance and Riester contracts are built (ARCHITECTURE "Holdings" and "Values") and tried only with made-up ones. To check with the first real ones:

- **Prices:** whether each position has units and a price. If not, every statement leads to a question.
- **Cash:** whether it is listed without a number though its account has statements of its own. Pica would count it twice, and can only tell if Claude reads the number.
- **Rates** for 100 units, as for yen: for now treated as if none were printed.
- **Pension fund certificates:** which figures are for the year before its day and which for the year ahead: only the former are read. Whether each forecast prints the interest it assumes, and says if it is guaranteed. Whether the age is printed as a number: without it, the pension is left out.
- **Numbers of contracts and members:** whether one is printed in full, and never only the AHV number. An account first recognized by its holder's name, as no number was printed, doesn't get a number later: a document with one makes a new account.
- **Life insurance:** whether the surplus is in the surrender value or next to it.
- **Riester contracts:** whether allowances are for the year, and not since the start.

**The account says what the money is for, the document how it is proven.** So the kind of a statement never follows from the type of its account:

| Retirement money | Account type | Statement |
|---|---|---|
| Pension fund from work | `pension_fund` | `movements` if it lists the year's contributions and interest, otherwise `value` |
| Life insurance | `life_insurance` | `value`; one with units of funds: `holdings` |
| Pillar 3a or vested benefits, as an account with interest | `pension` | `movements` |
| Pillar 3a or vested benefits, in ETFs or other funds | `pension` | `holdings`, read and proven like a depot |
| Riester contract and its successor since 2027 ("Altersvorsorgedepot") | `pension` | `holdings` with units of funds, `movements` if everything between two balances is listed, otherwise `value` |
| State pension: AHV/IV, German "gesetzliche Rente" | None | None: only filed, see "Expected pensions" under "Later" |

- **The line between them:** only what has a capital of its own is an account. A promise of a monthly pension is none, and never counts in a total. Any other contract, such as a German company or "Rürup" pension, follows the same rule.
- **From interest to funds:** a 3a account can change and stays the same account.

**One base:** every document that says what an account was worth on a day is a row in `statements`, whose `closing` is that value. So balances, questions, taking back, filing and account numbers work for every kind as they do today.

- **`statements.kind`:** besides `movements`, `holdings` and `value`, `loan`. Only `movements` has an `opening`; the others are for one day, so `first_day` is `last_day`.
- **Movements first:** a document with two balances and everything in between is `movements`, whatever the account, as that proves most. This includes a loan's account.
- **`terms`,** at most one row per statement: for a loan, new columns for interest rate, fixed until, repayment and due day.
- **One question, one place:** `src/server/accounts.ts` answers what each account was worth on a day: the latest `closing` up to then. Totals, spread and later charts use only that. An account without one is shown as unknown, never as zero.

**What Claude reads,** with a tool per kind next to `submit_reading`, and the same ticket, upload and account details:

| Document | Read | Value of the account |
|---|---|---|
| Interest notice or yearly statement of a loan | Its date, what is owed, each part of the interest with amount, rate and days, repayment, fees, amount due, due day, fixed until, and the borrowers with their shares if printed | What is owed, as a negative amount. A repayment counts once a later document shows it |

**How Pica proves it:** as for holdings, every figure read has to be printed in the PDF, and rounding may explain half of the last printed digit per figure, no more. Then:

- **Loans:** what is owed times rate times days is the interest, to the nearest 5 centimes, with 30 days a month or the actual days, over 360 or 365. Interest, repayment and fees are the amount due. What is owed is the same as before, less the repayments due since; if not, it is flagged, as an extra repayment is possible. A yearly statement without a rate is flagged too.
- **Unusual values and the same day twice:** as for holdings.

**Details:**

- **A loan's number is an account:** a mortgage in several parts ("Tranchen") is several accounts, each with its own rate.
- **Names and folders:** in the account's folder, as `Zinsabrechnung` instead of `Kontoauszug`.
- **Missing statements:** as for holdings, learned from the days between them.

**In totals:**

- **Retirement money** counts, but stays recognizable: in the spread by kind of account, each of its three types is a part of its own, also a 3a in ETFs.
- **By class:** pension funds and life insurance are a part of their own, as they don't say what they invest in.
- **Loans** count as debts, next to the spread and not in it.
- **Mortgages** have their own line and count only once the property's value is in Pica: without it, the total would be far too low.

### Property

Designed on January 1, 2027. It builds on mortgages being accounts ("Investments, debts and pension funds"). Nothing here comes from the import at first: people type it in, as with an account's name.

**Pages:** `/properties` ("Immobilien"), reached from the overview and `/assets`, lists every property with its value, its debt and what is left, and adds them up. `/properties/[id]` shows one, in this order, each part only if there is something in it:

1. Value, mortgages and what is left, for the whole property and for each person's share
2. Rent of the last 12 months, and what is left of it
3. Tenancies today, each with its tenant, since when, rent, what the rules allow now, the difference, and the deposit. Earlier ones only after a tap on "Frühere Mietverhältnisse anzeigen"
4. Costs per year and the renewal fund
5. Documents and contacts

**Tables,** each row with an ID. What changes over time is a new row with its first day, never an overwritten one, so that any past day can be worked out:

| Table | Holds |
|---|---|
| `properties` | The name people choose, country, currency, house or flat. No address: nothing needs it |
| `property_shares` | Who owns how much from which day |
| `property_values` | Day, value, and where it is from: purchase, appraisal, bank, or own estimate |
| `payee_properties`, `payment_properties` | Which property a payee's payments belong to, or a single one; like `payee_categories` and `payment_categories` |
| `property_years` | Per year: additional costs, and what was paid into the renewal fund and is in it |
| `tenancies` | What is rented, such as "Wohnung" or "Parkplatz", first and last day, and the tenant's name, phone and e-mail |
| `deposits` | Per tenancy: amount agreed, the bank, whether the account is in the tenant's name, the days it was paid and returned, and its latest known balance with its day |
| `rents` | Per tenancy and first day: net rent, advance on additional costs, and what the rent is based on ("Rent increases" below) |
| `contacts` | Of a property: name, phone, e-mail and role, `manager` ("Hausverwaltung") or `tenant_finder` ("Mietervermittlung") |

- **Links:** a mortgage's account and a document each get an optional `property_id`. To check with the first real mortgage: whether one is secured by several properties.
- **Access:** everybody reads and changes them, as with accounts. Row-level security as everywhere.

**Value:** people type in an estimate, and the latest up to a day counts for that day, without any change by Pica. Without one the value is unknown, never zero, and the property's mortgages don't count either.

- **No price index in the figures,** Claude's suggestion and open for Weili to decide otherwise: the Swiss one (IMPI, quarterly, by five types of municipality) and the German one (Häuserpreisindex, quarterly, by type of district) describe the average home. The Federal Statistical Office says that its model isn't meant for valuing single homes and rejects that use. So the index is only a hint next to an old estimate: "Seither sind die Preise im ganzen Land um 6 % gestiegen".
- **No valuation service:** it would need the address and details of the home. Somebody can use one and type in its result.
- **For taxes,** the official tax value is another figure and never the market value: it comes with "Taxes".

**Shares:** stored as a fraction of two whole numbers, as land registers print them and thirds aren't exact in percent; shown in percent. All shares from one day add up to one, or they aren't saved.

- **Whose:** somebody who signs in, a family member who hasn't joined yet, or somebody outside. The first two count in the family's totals, only the last doesn't.
- **Value, rent and costs** are split by the shares on their day, a mortgage by the borrowers' shares its document prints, otherwise by ownership. The mortgages' PR stores the borrowers in the same form.

**In totals:** `src/server/accounts.ts` adds the properties to what there was on a day, so that the overview, `/assets` and later charts agree. Property is a kind and a class of its own in the spread. Mortgages stay debts next to it.

**What is left of the rent:** what came in, less costs and loan interest, for the last 12 months, since some months are empty or have large repairs.

- **From payments:** rent, upkeep, insurance and the other costs assigned to the property. Advances on additional costs are in the rent received, and the bills they pay for are in the costs.
- **Loan interest from the loan's statements,** not from payments, which often include a repayment. A repayment is no cost: it lowers the debt. So payments in the categories for loans are left out here.
- **Payments into the renewal fund** are a cost when paid. What is in it is shown, but not added to the assets, as it goes with the property at a sale.
- **A deposit** is owed back and is no income, see "Deposits".
- **One payment for several properties,** as from a manager: to decide with a real one. Until then it belongs to none, and the page says what is missing.

**Deposits:** each tenancy shows its deposit account ("Kautionskonto"): what was agreed, what is on it, where, and whether it was paid and returned.

- **Never an asset:** the money is the tenant's until it is returned, whoever's name is on the account. If Pica knows the account from a statement, it is assigned to the tenancy, gives the balance, and is left out of all totals. Otherwise somebody types the balance in.
- **On an ordinary account of the family,** together with other money, it counts as a debt until it is returned.
- **To point out:** a deposit that wasn't paid in full, or wasn't returned after the tenancy ended.

**Rent increases:** Pica says what the rules would allow and why, never that it should be done; the owner decides and writes the letter. A rent that has to go down is shown just the same. Each `rents` row has its basis: `index` with the index's month and value, `reference_rate` with the rate and the index's value, or `other`, such as a stepped rent or the German local comparative rent, for which Pica calculates nothing.

- **Shown next to each other:** the net rent today, the rent by the index or the reference rate, and the difference as an amount a month, such as "1'500.00, nach Index 1'560.00, 60.00 mehr". Also from which day it could apply, and the index's values it comes from.

Found on January 1, 2027, by a search of official sites, whose pages couldn't be opened themselves. **Read the texts in force before building:**

| | Germany, index rent | Switzerland, index rent | Switzerland, otherwise |
|---|---|---|---|
| Law | § 557b BGB | Art. 269b OR, Art. 17 VMWG | Art. 13 and 16 VMWG |
| Follows | Consumer price index (VPI), in full | Consumer price index (LIK), in full at most | Mortgage reference rate, and 40% of inflation |
| Only if | Agreed in writing | The landlord can't end the contract for five years | No index or stepped rent was agreed |
| How often | The rent stays the same for at least a year | After a new index is published | At the next date the contract could be ended |
| Notice | In text form, with the change of the index and the new rent or the increase in money; due from the month after next | On the canton's form, at least 30 days to the end of a month | On the canton's form, at least 10 days before the notice period begins |
| Goes down | With the index | With the index | If the rate falls |

- **Germany, about to change:** on December 17, 2026, the Bundestag passed a limit ([21/6807](https://dserver.bundestag.de/btd/21/068/2106807.pdf) as changed by [21/9936](https://dserver.bundestag.de/btd/21/099/2109936.pdf)). Where a state has lowered the cap on rent increases to 15%, only half of what the index rose above 3% in a year counts. What decides is where the home is when the letter arrives, so older contracts are affected too. Not in force yet: the Bundesrat and the publication were still missing. So a tenancy needs the answer to "Gilt hier die tiefere Kappungsgrenze?", with a link to the state's list. Open: how the 3% apply if the last change is several years ago.
- **Switzerland, reference rate:** [1.25%](https://www.bwo.admin.ch/de/referenzzinssatz) since September 2, 2025, confirmed on December 1, 2026; published in March, June, September and December. Below 5%, a quarter point more allows 3% more rent, a quarter point less is 2.91% less. A change of the VMWG is due by April 2027, on the permitted return; a cut from 40% to 28% of inflation had been proposed, and whether it is still planned wasn't found.
- **Indexes and the rate** are stored by the daily job, like exchange rates, so that no page depends on another service. To try, as no host could be reached: GENESIS-Online of the German statistical office (table 61111-0002, free, needs an account and its token as an environment variable), and a file the Swiss one offers for its index. The reference rate changes so rarely that the owner can type it in.

**Tenants and contacts** are personal data of strangers: skill `privacy-check`, and the privacy page names them.

- **Who sees them:** everybody in the family, like everything else. Weili decided so on January 1, 2027: all see the bank statements anyway, and own much of the property together.
- **Of a property,** not of a tenancy: its manager, and who finds tenants for it, such as a relocation agent. They stay when tenants change, until somebody removes them. A tenancy has only its tenant.
- **Only what is needed** to reach them: no copies of IDs, no salary slips. Never in notifications or logs, and never given to Claude.
- **Earlier tenants:** their phone and e-mail are deleted once the tenancy has ended and somebody has confirmed that the deposit and the last settlement are done. "Prüfen" asks for that after the last day. The name, the days and the rents stay as the history, until somebody deletes the tenancy.

**Documents** stay in OneDrive. Somebody assigns a filed one to a property, and its page links to it. Later Claude can read the figures of a rental contract, a purchase or a manager's yearly settlement, and Pica proves them as for other documents; the tables stay the same.

**What builds on it,** checked against this design:

- **Family balances:** who received the rent or paid the interest comes from the payment's account, who it belongs to from the shares on that day.
- **Returns:** the purchase is the first value, and rent left and later values are the rest. An addition that raised the value is upkeep here; to decide then whether it counts as money put in.
- **Retirement forecast:** per person, either their share of the rent left, or value less mortgage.
- **Taxes:** rent, costs and interest per property, person and calendar year. Needs categories finer than "property_upkeep", such as management and insurance, which can be added any time.
- **Advisor:** reads the same figures, never tenants or contacts.

### Names and IDs

- **Files:** known by their OneDrive ID, and by their fingerprint if that is lost, for example after a move to another storage. Name and folder can change at any time.
- **Links to OneDrive:** built by Pica from the file's ID, not taken from Claude. Still to try with a real file.
- **Categories, account and document types:** a fixed key such as `cash_account`, shown in each person's language.
- **Names people choose,** such as an account's: text on a record with an ID, the same in every language.
- **Several accounts in one document:** pending for now, as it can only be filed in one place. To decide with the first real one, probably a bank's overview of all assets ("Vermögensausweis"). `statements` already allows several per document.
- **File and folder names** have only one language, German, and no holder: that is open when an account's first statement is filed, and files don't move again.

### Family and privacy

- **Pica is made for one family,** not for any: no groups, private or joint accounts, roles, rules or dashboards to put together oneself, other storages or other AI assistants. Whoever hosts it sees everything anyway. Others can copy and adapt it.

- **The menu** is full. "Prüfen" is reached from the overview, "Familie" from the profile.
- **The security review is repeated** whenever sign-in, access or the import changes.
- **Before real documents, empty the import's tables** once, by a migration: the made-up documents tried in production are in them, and the import log can't be deleted otherwise.
- **Before real documents, an emergency plan:** how to take Pica offline, sign everyone out and replace every key within minutes, tried once.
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
- **Salary slips:** read the gross salary, each deduction and what is paid out, per person and month. Until then they are only filed. Decided on January 1, 2027.
  - A view shows how the gross salary becomes the amount paid out, and what the employer pays on top. In Switzerland and Germany, employers pay part of the contributions for retirement: AHV and pension fund, or "gesetzliche Rentenversicherung" and company pension. Each contribution has both shares, the employer's only if the slip or the certificate prints it, never estimated
  - Proof: gross salary less deductions is the amount paid out, and a payment of that amount arrived in an account
  - Nothing counts twice: only the payment is income. What goes to the pension fund is in the assets through the certificate's value, and contributions to AHV, the state pension and insurances are no assets
  - Certificates: store the person's and the employer's share too, if printed; today `terms.paid_in` has both together
  - "Taxes" uses the figures
- **Invoices:** read them, match them with payments and use them for the category. Group them, for example to see what one vacation cost.
- **New categories:** if none fits, Claude proposes a name during the import, kept with the payment. "Prüfen" lists the proposals, each with its number of payments, to accept or decline; accepting one also sorts those payments. An accepted category is a record with an ID, as people chose its name; the built-in ones keep their keys. Payments imported before have no proposal.
- **Protected PDFs** wait as pending for now. Later, a member enters the password in Pica's settings, per bank. It is stored encrypted, with the key in an environment variable. Pica unlocks the file in memory and gives Claude only its text. Without the right password, or if it is a scan, the file waits as pending.
- **A longer statement over months Pica already has,** such as a yearly one, overlaps and waits as pending. If its balances match, file it without counting anything twice.
- **Closed accounts:** "Konto ist aufgelöst" only at a balance of zero; the account is then hidden under "Aufgelöste Konten", never deleted. Otherwise Pica asks for the final statement.
- **Expected pensions:** per person and source, how much a month (or as a capital), from which age, and on which day a document said so. Those from the statements of pension funds, insurances and contracts are stored and shown per account (ARCHITECTURE "Expected pension"). Still to come: all of a person together, and how they changed over the years.
  - Also from the AHV's estimate ("Rentenvorausberechnung") and the German "Renteninformation". The AHV's "Auszug aus dem individuellen Konto" has only incomes and years of contributions: it can show missing years, but no pension. Until then these documents are filed as `state_pension` in `Vorsorge/<year>`, so that Claude can find and read them again. They have no account: `expected_pensions.statement_id` then becomes optional, next to the document, its day, currency and the person
- **Own forecast:** for one pension fund, life insurance, contract or depot, what it may be worth at an age, next to the forecasts of its insurer or fund, also in the chart by age. Decided on January 1, 2027.
  - From today's value, what is paid in each year, and compound interest, at a pessimistic, a medium and an optimistic rate. A person chooses the rates and can change what is paid in; the latest document's figures are the suggestion
  - Costs count: for an insurance, part of each premium isn't saved
  - The provider's forecasts stay as printed, each with its rate, and are never averaged with the own one, as each provider assumes something else. If both differ a lot at a similar rate, the page says that costs or an assumption may be missing. What is guaranteed is the lower limit
  - A capital becomes a pension with the fund's own conversion rate: the pension over the capital its certificate expects at that age
  - Only the own assumptions are stored, in a table of their own, the result is calculated. It needs the year of birth: skill `privacy-check`
  - The retirement forecast uses the own forecasts, as they all assume the same
- **Regular income:** salary, pensions being paid, and rents, each with its amount a month and since when, worked out from the payments and not typed in.
  - What is left of a property's rent: see "Property" under "Decisions"
- **Retirement forecast:** per person and for the family, in today's money: how much comes in a month after retirement, how much is missing for the life they want, how much savings cover that, and whether they are on the way there.
  - In: expected pensions, rents that are left, the assets, and today's average spending a month as the suggestion for later spending
  - Return: an assumption per class of assets. What the family's own assets brought so far is shown next to it, but isn't the suggestion: a few years say little about the next twenty
  - Assumptions, each shown and changeable: year of birth, age at retirement, spending, inflation, return, until which age the money has to last. The result is a range, not one number
  - Nothing counts twice: a pension fund is either a pension or a capital, a property either rent or its sale, and retirement money counts only from the day it can be taken out
  - Before taxes, until "Taxes" is built, and the page says so. It calculates and gives no advice
  - Needs the expected pensions, regular income and "Property" first. Year of birth is new personal data: skill `privacy-check`
- **Contracts and regular invoices:** derive regular payments from them, and a forecast.
- **Returns:** what the investments brought over a span of time, in total and per position, and compared with property, time deposits and retirement money.
  - Needs what went in and out, which `holdings` doesn't have: a depot that grew may only have got more money. So purchases, sales, dividends, fees, deposits and withdrawals get a table of their own, each row with its document. `holdings` stays as it is and proves them: the units before, plus bought, less sold, are the units after
  - One measure for all kinds, so that they compare: the yearly return on the money put in, counting when it went in and out. For property that is the rent left and the change in value; until its value is known, only the rent
  - A span starts and ends on days with a statement. Without everything in between, Pica shows no return and says what is missing
  - Where: a comparison of all kinds on `/assets`, and the details of a depot on its account's page
  - Currency: each position in its own. Totals and comparisons in the person's currency for totals, as returns in different currencies can't be added or compared; switching a position to it shows apart what exchange rates added or took
- **Costs of investments:** per depot and year: fees for buying and selling, custody fees, and the running costs inside the funds (TER), in francs and in percent of the value, to compare with other providers. Fees come from the same table as returns. To decide: where a fund's TER comes from; banks' yearly cost reports, filed as `cost_information`, often have it.
- **Taxes:** a page per person, year and country with everything for the return in Switzerland and Germany: salary, other income, securities with their value on December 31 and dividends, account balances and interest, mortgages and their interest, rents and upkeep per property, payments into retirement money, insurance, medical costs, donations.
  - A list of what is missing or often forgotten, such as invoices for upkeep or insurance premiums, also under "Prüfen"
  - Certificates are compared with the values and loan interest Pica has; they don't count as a value themselves
  - It collects figures and doesn't fill in or send a return. What counts where, with property in both countries, is checked against the official guides each year
- **Property:** the page "Immobilien", as decided under "Property" above. One PR each, in this order, after the mortgages:
  1. Properties with their shares and values, mortgages assigned to them, and both in the totals
  2. Payments assigned to a property, yearly costs and the renewal fund, and what is left of the rent
  3. Tenancies and rent increases
  4. Contacts and links to documents
- **Family balances:** between each two people, what one has paid or received for the other, and what is left after both directions. Worked out from the payments and the ownership shares, not stored.
  - Somebody pays what is another's, such as the interest on their mortgage or upkeep of their share: a payment from the one to the other
  - Somebody receives what is another's, such as the whole rent of a shared property: they owe the others their shares
  - A transfer between the two settles it
  - Each is one more flow from one person to the other in `src/lib/family-balances.ts`, which has only the transfers now. Rent somebody keeps for an owner is a flow from the owner. Once all are in, the page can say who owes whom
  - Both count as owed until somebody marks a payment as a gift
  - Needs the accounts of everyone involved in Pica, and payments assigned to a property or mortgage. Pica knows who paid only by the account's one holder, so a shared account needs an answer too
- **Company expenses:** a payment can be marked as paid for the employer, next to its category. A list per person and month, with its receipts, to hand in; what was paid back is matched, and what is still open is shown. They don't count as the family's spending.
- **Links to online banking:** per bank, pension fund or depot, typed in by a person. Never taken from a document or from Claude, as a false one could lead to a copied sign-in page. Only `https`.
- **Notifications:** in the app and on the phone, without names or amounts.
- **More data:** other insurance, a business as separate accounts.
- **Languages:** English and Simplified Chinese besides German, chosen by each person. The privacy and legal pages stay in German.
- **Change history:** who changed what and when: account details, answers under "Prüfen", imports taken back. Best before the others join, as earlier changes can't be reconstructed.
- **Profile pictures** for each person.
- **Fact sheets of funds that aren't ETFs:** no free official source by ISIN found on January 1, 2027.
- **Class of funds ESMA's register doesn't have:** OpenFIGI knows unlisted Swiss funds, but not what they invest in. The register also calls a fund of property shares shares, so that one has to be corrected by hand.
- **Link to an account's folder** in OneDrive, on the account's page. Pica knows only the IDs of files (see "Names and IDs"). To try with Claude: whether the connector names a folder's ID when a file is moved there, so that `confirm_move` can hand it in and Pica builds the link as for files. A family may move a folder, so the ID counts, never the name.
- **Pin and hide accounts:** pinned ones come first; closed or unwanted ones are hidden, but can be shown again. A hidden account still counts in the totals, so that none is too low unnoticed.
- **Ideas:** monthly summary, emergency folder, contract deadlines, budgets.
- **Last:** Claude as a personal finance advisor, through a second connection that can only read, with a key of its own, and is off by default. It gives the figures the pages show, never tenants, contacts or account numbers. Advice is Claude's and not Pica's, and what it reads leaves Pica: whoever turns it on is told so.
