# Roadmap

What comes next for Pica, with the decisions a later change needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap".

## First version

1. **Try the import on a schedule:** by hand it works (see "Import"). Still open: does the routine start by itself, and how much of the plan's allowance does it use?
2. **Drop what is unused** since 0.4.0, which no deployed version writes to anymore: the tables for groups, people, holders and changes, `accounts.user_id`, `accounts.visibility` and `invitations.group_id`.
3. **Real documents:** a few statements first, in a dry run, then imported.
   - Also first, a dry run with copies of about 20 of them (ARCHITECTURE "Dry run"), one or two of each kind and two months in a row of one account. What its report shows as difficult comes before the real import. It can't show pages and charts with the real figures, or whether renaming and moving work
4. **Money between family members:** `/family-balances` shows transfers and, on request, shares of rents, costs and interest; what is still missing is "Family balances" under "Later".

## Decisions

### Import

- **Only Claude reaches the family's storage.** Pica has no access to OneDrive. Originals are renamed and moved, never deleted.
- **Claude sends each file with its reading.** Pica reads the amounts in the file itself, compares them, and discards its copy.
- **A Claude routine can do it** (tried on December 31, 2026, with made-up files): the Microsoft 365 connector gives the original file, unchanged, also a locked one, if its address ends with `?as=file`, and only its text otherwise; renaming, moving and the upload needed no approval. The connector refuses a file that isn't really a PDF, so that one never reaches Pica.
- **PDF text is read with pdf.js.** On test files it found every amount.
- **File upload:** Vercel's limit is 4.5 MB per request; sending in parts can wait.
- **Results:** what adds up is imported at once. What stands out is imported and flagged, with a reason and a recommendation. Only what can't be processed goes to the pending folder.
- **After each run the inbox is empty:** every file is filed, a duplicate, or pending with one sentence on what to do.
  - Photos of documents (JPG, PNG, HEIC): read like a scan, imported and flagged if the sums prove themselves
  - Excel and CSV: pending, with the request for the PDF, as anyone can change their figures
  - Other documents: filed without reading a figure. Once Pica can use a kind, such as tax certificates, Claude reads the filed ones again
  - What nobody can tell the kind or sender of: pending. Hidden system files are ignored
- **Sums that don't add up are never accepted.** This can't be switched off. A card bill's rounding counts only if the document prints the exact total, of the bill or of its cards.

### Connection to Claude

- **MCP, for imports only:** it can hand in documents and confirm moves. It can't show balances or payments, change settings or invite people.
- **A connection key instead of OAuth:** long and random, shown once, stored as a hash and valid for 90 days. Still to build: making and removing it in Pica, instead of with a script and a new deployment, and a warning before it expires. A complete sign-in service would be more code to keep safe than one connection needs.
- **The user's own Claude subscription:** Pica holds no AI key and calls no AI service.

### Currencies

- **Amounts over time,** such as balances: each with the rate of its day, or of the last working day before it. The rates since December 31, 2024 are stored.
- **Transfers between two currencies** aren't recognized yet, as the amounts differ. To decide with real ones: how far the bank's rate may be from that of the day.
- **Vercel Schedules** replaces cron jobs, which Vercel calls legacy since December 2026. It was still in beta on January 1, 2027, and a deployment that uses it fails unless the team has it. Once it is open to all, the jobs can move without a secret: functions only Vercel can call.

### Investments, debts and pension funds

Decided on January 1, 2027, without real documents: try one of each kind before building its part. Depots with their trades, pillar 3a accounts in funds, pension funds from work, life insurance, Riester contracts, mortgages and loans are built (ARCHITECTURE "Holdings", "Trades", "Values" and "Loans") and tried only with made-up ones. To check with the first real ones:

- **Prices:** whether each position has units and a price. If not, every statement leads to a question.
- **Cash:** whether it is listed without a number though its account has statements of its own. Pica would count it twice, and can only tell if Claude reads the number.
- **Rates** for 100 units, as for yen: for now treated as if none were printed.
- **Pension fund certificates:** which figures are for the year before its day and which for the year ahead: only the former are read. Whether each forecast prints the interest it assumes, and says if it is guaranteed. Whether the age is printed as a number: without it, the pension is left out.
- **Numbers of contracts and members:** whether one is printed in full, and never only the AHV number. An account first recognized by its holder's name, as no number was printed, doesn't get a number later: a document with one makes a new account.
- **Life insurance:** whether the surplus is in the surrender value or next to it.
- **Riester contracts:** whether allowances are for the year, and not since the start.
- **Time deposits:** whether the statement prints the interest and the last day, and how a renewal looks. A confirmation without balances is only filed, so its terms are typed in.
- **Mortgages and loans:**
  - Whether several parts ("Tranchen") in one notice have numbers of their own. Without, the file waits as pending, as nothing says which part is which in the next notice
  - Whether the days are printed, and not only from when to when. Without them, every notice leads to a question
  - Whether the debt is the one before the repayment, and a notice and a yearly statement for the same day agree. Pica keeps one of them per day, the other is a duplicate or waits
  - Whether rates that change every day (SARON) are printed as one average, and the margin with them. Without one rate, the interest can't be checked, and the notice leads to a question
  - How borrowers and their shares are printed, such as "je zur Hälfte", which Pica doesn't take as a share
  - For a loan with constant payments, as usual in Germany: whether its debt follows the plan to within 5 cents per payment, as banks count days and round differently
  - Not planned: indirect amortization, through a pledged pillar 3a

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

**One question, one place:** `src/server/accounts.ts` answers what each account was worth on a day: the latest `closing` up to then. Totals, spread and later charts use only that. An account without one is shown as unknown, never as zero.

**In totals:**

- **Retirement money** counts. A Säule 3a is spread by what it holds.
- **By class:** pension funds and life insurance are a part of their own, as they don't say what they invest in.
- **Mortgages** count as debts once their property has a value in Pica, and until then in no sum. `wealthFor` in `src/server/accounts.ts` decides it.

### Property

Designed on January 1, 2027. Properties with their shares, values, mortgages, payments, yearly figures, tenancies, rents, deposits, contacts and documents are built (ARCHITECTURE "Properties"), what follows is still to come. Nothing here comes from the import at first: people type it in.

**On `/properties/[id]`,** in this order, each part only if there is something in it:

1. Value, mortgages and shares (built)
2. Rent of the last 12 months, and what is left of it (built)
3. Tenancies and index rents (built), still to come: what the rules allow for other Swiss rents
4. Costs per year and the renewal fund (built)
5. Contacts and documents (built)

**Tables,** each row with an ID. What changes over time is a new row with its first day, never an overwritten one, so that any past day can be worked out:

| Table | Holds |
|---|---|
| `rents`, more columns | The reference rate a rent is based on ("Rent increases" below) |

- **Access:** everybody reads and changes them, as with accounts. Row-level security as everywhere.

**Value:** the latest one typed in counts, without any change by Pica.

- **No price index in the figures:** the Swiss one (IMPI, quarterly, by five types of municipality) and the German one (Häuserpreisindex, quarterly, by type of district) describe the average home. The Federal Statistical Office says that its model isn't meant for valuing single homes and rejects that use. So the index is only a hint next to an old estimate: "Seither sind die Preise im ganzen Land um 6 % gestiegen".
- **No valuation service:** it would get the address and details of the home. Somebody can use one and type in its result.
- **For taxes,** the official tax value is another figure and never the market value: it comes with "Tax figures".

**Shares:** rent and costs are to be split by the shares on their day, like the value. The property's page shows them only for the whole property; what one owner pays or receives for another is in the family balances.

- **Somebody who joins later** and was named as an owner before: for now the shares are set again by hand. To build if it happens: joining as one of those named.
- **A mortgage moves to another property,** as when a home is sold and the next one bought. For now it can be taken off the one and assigned to the other, but Pica doesn't keep which it was for before. To build: a first and a last day in `mortgage_properties`, so that past days keep the earlier property. The mortgage stays the same account with its statements.
- **Sold:** for now, a new share from the day of the sale gives all of it to somebody outside the family, and the property stays in the list. To build with the first sale: a last day, and the price.

**What is left of the rent** is built (ARCHITECTURE "Properties"). Still open:

- **One rent for a flat and its space,** which a tenant may pay together: divided by the parts somebody types in for the payee (`weight`). Now that a tenancy has a rent for each property, its payments can be divided by those of their day, and the typed parts stay for other payments. For that, a tenancy needs to know its payee, chosen by a person, as names differ.
- **Assigned while importing:** Claude could suggest the property. Not before the import is tried with real documents.

**Deposits** are typed in (ARCHITECTURE "Properties"). Still open:

- **If Pica knows the account** from a statement, it is assigned to the tenancy, gives the balance, and is left out of all totals. Until then such an account would count as an asset.
- **On an ordinary account of the family,** together with other money, it counts as a debt until it is returned.

**Rent increases:** Pica says what the rules would allow and why, never that it should be done; the owner decides and writes the letter. A rent that has to go down is shown just the same. Index rents are built (ARCHITECTURE "Properties"). Still open is the Swiss rent without an index: a `rents` row gets one more basis, the reference rate with the index's month, and the page shows it like an index rent.

Read on January 1, 2027, in the texts in force: Art. 13 and 16 VMWG, and Art. 269d OR.

- **Follows** the mortgage reference rate, and 40% of inflation. Only if no index or stepped rent was agreed. It goes down if the rate falls.
- **Notice:** on the canton's form, at least 10 days before the notice period begins, for the next date the contract could be ended.
- **Germany, about to change:** on December 17, 2026, the Bundestag passed a limit ([21/6807](https://dserver.bundestag.de/btd/21/068/2106807.pdf) as changed by [21/9936](https://dserver.bundestag.de/btd/21/099/2109936.pdf)). Where a state has lowered the cap on rent increases to 15%, only half of what the index rose above 3% in a year counts. What decides is where the home is when the letter arrives, so older contracts are affected too. Not in force yet: the Bundesrat and the publication were still missing. So a tenancy needs the answer to "Gilt hier die tiefere Kappungsgrenze?", with a link to the state's list. Open: how the 3% apply if the last change is several years ago.
- **Switzerland, reference rate:** [1.25%](https://www.bwo.admin.ch/de/referenzzinssatz) since September 2, 2025, confirmed on December 1, 2026; published in March, June, September and December. Below 5%, a quarter point more allows 3% more rent, a quarter point less is 2.91% less. A change of the VMWG is due by April 2027, on the permitted return; a cut from 40% to 28% of inflation had been proposed, and whether it is still planned wasn't found.
- **The reference rate** changes so rarely that the owner can type it in. The index is stored.

**Documents:** later Claude can read the figures of a rental contract, a purchase or a manager's yearly settlement, and Pica proves them as for other documents; the tables stay the same.

**What builds on it,** checked against this design:

- **Returns:** the purchase is the first value, and rent left and later values are the rest. An addition that raised the value is upkeep here; to decide then whether it counts as money put in.
- **Retirement forecast:** per person, either their share of the rent left, or value less mortgage.
- **Taxes:** rent, costs and interest per property, person and calendar year. Needs categories finer than "property_upkeep", such as management and insurance, which can be added any time.
- **Advisor:** reads the same figures, never tenants or contacts.

### Matching documents with payments

Designed on January 2, 2027, without real documents. One base for every document that says what was or will be paid: invoices and refunds first, later a manager's yearly statement, salary slips and tax certificates.

**What a document says,** one row per amount in the table `document_amounts`: what it is as a fixed key such as `invoice` or `refund`, amount with the sign it has on an account, currency, the name of the other side, from and until when a payment can be expected, and the payment reference as a keyed hash. If the document says so, also which property and which person it is for. Only amounts that are paid belong there: what a document compares or divides, such as the cost lines of a manager's statement, gets a table of its own.

**An amount for a whole year** is compared with the sum of its payments. Its key says which count: for advance payments those of the property to that payee, for a net salary those to that person from the employer.

**How it meets its payment:**

| Match | When | What happens |
|---|---|---|
| Sure | Same amount, currency and reference | Counts by itself |
| Likely | Same amount and currency, the days fit, the name is similar, and no other payment or document fits | A suggestion, to confirm with one click |
| Differs | The payments of a whole year add up to something else | The difference is shown, as it can have a good reason, such as expenses paid with the salary |
| Open | Anything else | The document is listed as open: not paid yet, paid in cash, or the statement is missing |

- **Worked out on every visit,** like transfers. Only what somebody confirmed, declined or chose is stored, in `payment_matches`, with the part of the payment, so that one payment can be for several invoices and one invoice be paid in parts.
- **It never changes a figure.** Balances and sums come from payments alone; a match adds a receipt, and a reason to suggest a category or a property.
- **References** are long numbers, which Pica shortens in a payment's text before storing it. So Claude has to read a payment's reference too, and Pica stores only its hash. Payments imported before have none, and get suggestions at best.
- **What stands out:** an invoice paid twice, or with another amount.
- **Undone imports:** deleting a statement or a document deletes its matches.
- **Privacy:** of an invoice only sender, amounts, days and the reference's hash, never what it was for, as that can be about somebody's health.

**Medical costs and refunds:**

- **Who pays the invoice** differs: the patient, who then gets a refund, or the insurer, who then asks the patient for their share. So an invoice of the second kind never counts as open.
- **The insurer's statement** is read line by line: what was billed, what isn't covered, the deductible, the percentage and the contribution for a stay in hospital that the patient pays, and what the insurer pays. Proof: billed less all parts of the patient is what the insurer pays, and all lines give the amount paid out or asked for. That amount is matched with a payment, each line with its invoice.
- **Pica takes the shares from the statement** and doesn't work them out, as tariffs differ. Per person, insurer and year it adds them up and points out if more was taken than the deductible typed in, or than the yearly limit of the percentage.
- **Result per person and year:** billed, refunded, paid by oneself, still to hand in, and how much of the deductible is left. "Tax figures" use what was paid by oneself.
- **To read in the official texts before building:** by search only, Swiss basic insurance has a deductible of 300 to 2500 francs for adults, then 10% up to 700 francs a year (40% for some medicines), and 15 francs a day in hospital. Private insurance, also in Germany, follows its contract.

**Not before** the statements of every bank, depot, pension and loan can be imported, as payments are what documents are matched with. Decided on January 2, 2027.

**Build order,** one PR each:

1. The base, with invoices: read, match, confirm, and a list of open ones
2. The insurer's statements, matched with invoices and payments
3. Medical costs per person and year
4. Suggestions from payments alone, each to confirm: a tenant's monthly payment and deposit, the holder of an account and the borrowers of a loan by their printed names, a loan's plan from how its debt went down, and pensions already being paid

To try before step 1 is released: a few real invoices, one with a QR bill, one paid by card, one from a doctor and its refund.

### Names and IDs

- **Files:** known by their OneDrive ID, and by their fingerprint if that is lost, for example after a move to another storage. Name and folder can change at any time.
- **Links to OneDrive:** built by Pica from the file's ID, not taken from Claude. Still to try with a real file.
- **Categories, account and document types:** a fixed key such as `cash_account`, shown in each person's language.
- **Names people choose,** such as an account's: text on a record with an ID, the same in every language.
- **Several accounts in one document:** built for payments (`submit_accounts`) and loans (`submit_loans`), tried only with made-up documents. An account that shows only what it is worth on a day, or a depot next to an account, makes the file wait, as does a bank's overview of all assets ("Vermögensausweis"). To decide with the first real one; the storage, filing, questions and undo already work for any kind.
- **File and folder names** have only one language, English, and no holder: that is open when an account's first statement is filed, and files don't move again.

### Family and privacy

- **Pica is made for one family,** not for any: no groups, private or joint accounts, roles, rules or dashboards to put together oneself, other storages or other AI assistants. Whoever hosts it sees everything anyway. Others can copy and adapt it.

- **The menu** has every page once, in groups, and leads to it in one click; a page planned below gets a place in one of them, not a link on another page. Settings of the app go on `/settings`, what each person chooses for themselves, such as the language, on `/profile`. Decided on January 2, 2027.
- **The security review is repeated** whenever sign-in, access or the import changes.
- **Later, inline scripts:** the content security policy still allows them (`'unsafe-inline'`), as Next.js needs them for pages it builds in advance. Pica never shows stored text as HTML, so this is only a second lock.
- **Importing:** only the owner imports, with the one connection key.
- **Holders are chosen by hand,** once per account. The name printed on the statement is shown next to it. Until somebody has joined, their accounts stay open.
- **Each payment keeps** its statement, so that one can be undone.
- **Never stored:** the PDF, and a full account number. Numbers in the bank's text of a payment are shortened first.
- **Accounts aren't added by hand.** They come from the import, or from a one-time takeover of older data.
- **Money is `numeric` in Postgres and decimal in code,** never a JavaScript number.

## Later

- **Other documents:** salary slips, tax certificates, invoices and contracts, in the same list and log as statements. What is missing stays in one place, "To check": a salary slip if a salary came without one, a tax certificate after the end of the year, an invoice only where it is needed, such as for medical costs or taxes.
- **Salary slips:** read the gross salary, each deduction and what is paid out, per person and month. Until then they are only filed. Decided on January 1, 2027.
  - A view shows how the gross salary becomes the amount paid out, and what the employer pays on top. In Switzerland and Germany, employers pay part of the contributions for retirement: AHV and pension fund, or "gesetzliche Rentenversicherung" and company pension. Each contribution has both shares, the employer's only if the slip or the certificate prints it, never estimated
  - Proof: gross salary less deductions is the amount paid out, and a payment of that amount arrived in an account
  - Nothing counts twice: only the payment is income. What goes to the pension fund is in the assets through the certificate's value, and contributions to AHV, the state pension and insurances are no assets
  - Certificates: store the person's and the employer's share too, if printed; today `terms.paid_in` has both together
  - "Tax figures" uses them
- **Invoices and refunds:** as designed under "Matching documents with payments". After that, group invoices, for example to see what one vacation cost.
- **New categories:** if none fits, Claude proposes a name during the import, kept with the payment. "To check" lists the proposals, each with its number of payments, to accept or decline; accepting one also sorts those payments. An accepted category is a record with an ID, as people chose its name; the built-in ones keep their keys. Payments imported before have no proposal.
- **A longer statement over months Pica already has,** such as a yearly one, overlaps and waits as pending. If its balances match, file it without counting anything twice.
- **Closed accounts:** "Account is closed" only at a balance of zero; the account is then hidden under "Closed accounts", never deleted. Otherwise Pica asks for the final statement.
- **Expected pensions:** per person and source, how much a month (or as a capital), from which age, and on which day a document said so. Those from the statements of pension funds, insurances and contracts are stored and shown per account (ARCHITECTURE "Expected pension"). Still to come: all of a person together, and how they changed over the years.
  - Also from the AHV's estimate ("Rentenvorausberechnung") and the German "Renteninformation". The AHV's "Auszug aus dem individuellen Konto" has only incomes and years of contributions: it can show missing years, but no pension. Until then these documents are filed as `state_pension` in `Vorsorge/<year>`, so that Claude can find and read them again. They have no account: `expected_pensions.statement_id` then becomes optional, next to the document, its day, currency and the person
- **Own forecast:** for one pension fund, life insurance, contract or depot, what it may be worth at an age, next to the forecasts of its insurer or fund, also in the chart by age. Decided on January 1, 2027.
  - From today's value, what is paid in each year, and compound interest, at a pessimistic, a medium and an optimistic rate. A person chooses the rates and can change what is paid in; the latest document's figures are the suggestion
  - Costs count: for an insurance, part of each premium isn't saved
  - The provider's forecasts stay as printed, each with its rate, and are never averaged with the own one, as each provider assumes something else. If both differ a lot at a similar rate, the page says that costs or an assumption may be missing. What is guaranteed is the lower limit
  - A capital becomes a pension with the fund's own conversion rate: the pension over the capital its certificate expects at that age
  - Only the own assumptions are stored, in a table of their own, the result is calculated. It needs the year of birth, which `retirement_plans` has
  - The retirement forecast then uses the own forecasts, as they all assume the same. Its table `forecast_assumptions` has returns by class, and `retirement_plans` the year of birth
- **Easier questions under "To check":** decided on January 2, 2027, in this order:
  - Everything in one place: the button for the PDF, the amount to look for, and the balances before and after
  - Shorter questions, such as "Is this balance right?", with the reason on a click
  - What happens is said under each answer, such as that the import is undone
  - Ask less: a question closes by itself once a later statement proves its balance, and only then. Several questions with one cause, such as a missing statement, become one
  - "I'm not sure" puts a question aside or hands it to somebody in the family, with a note
  - One question at a time on the phone, with how many are left
- **Payments that stand out** (ARCHITECTURE "Payment that stands out"): Claude chose the limits on January 1, 2027, without real statements. To check with the first ones: how many ordinary payments stand out, and whether banks print a payee always the same way, as another spelling looks like somebody new, or like a regular payment that stopped. The family can change the limits on `/check/rules`.
- **Regular income and fixed costs** (ARCHITECTURE "Regular payment"): Claude chose the rules on January 1, 2027, without real statements. To check with the first ones: what is missing and what is there by mistake, also whether banks print a payee always the same way.
  - If needed: add or remove one by hand. That needs a table
- **Retirement forecast, what is still missing** (the rest is built, ARCHITECTURE "Retirement forecast"):
  - Costs of a property that is rented out are in both suggestions, the spending and what is left of the rent. For now the page says to take them off the spending
  - A home that is sold: its value less the mortgage from a chosen age on, instead of its rent. Never both
  - A pension fund taken partly as a capital: today somebody chooses all of it or the pension (`accounts.takes_capital`)
  - What the family's own assets brought so far, next to the assumed returns, but not as the suggestion: a few years say little about the next twenty. Needs "Returns"
  - Taxes on pensions, and those on a capital by canton and amount instead of one typed rate (`payout_tax`)
  - A couple whose money and spending are shared: today each person is calculated alone, and the sums are added up
  - The expected pensions from "Expected pensions", instead of typing in those of the AHV and the German state
- **Contracts and regular invoices:** derive regular payments from them, and a forecast.
- **Returns, compared:** a depot's return and costs per year are built (ARCHITECTURE "Returns"), tried only with made-up documents. Next: compare all investments with property, time deposits and retirement money, on `/assets`.
  - One measure for all kinds, so that they compare: the yearly return on the money put in, counting when it went in and out. For property that is the rent left and the change in value; until its value is known, only the rent
  - Currency: each position in its own. Totals and comparisons in the person's currency for totals, as returns in different currencies can't be added or compared; switching a position to it shows apart what exchange rates added or took. So far everything is in the depot's currency
  - Trades listed only inside a depot's statement, as brokers do, aren't read yet: `submit_holdings` could take them along
  - To check with the first real documents: a trade around a statement's day can look missing if the bank counts units from the day of settlement; and how banks print custody fees, often only in the cash account's statement
  - What was bought before the first document has no day of purchase
- **Costs inside funds** (TER): per depot and year, next to the fees paid, to compare with other providers. To decide: where a fund's TER comes from; banks' yearly cost reports, filed as `cost_information`, often have it.
- **Tax figures** (ARCHITECTURE "Tax figures"), still to come, one PR each:
  - Typed in per property: what depreciation needs; finer categories for its costs
  - Certificates of banks, loans, retirement money and salaries, read and compared with what Pica has; they never count in a balance
  - Dates of purchases and sales, and income with the tax withheld, per security: `tradesOf` in `src/server/trades.ts` has them. The Swiss list of securities asks for income with and without Verrechnungssteuer apart
  - To compare, each with what Pica has: a salary certificate's net salary with the payments, a tax statement with balances, interest and dividends, premiums and contributions with the payments, a tax assessment with the return
  - **Manager's yearly statement, read and checked:** the building's total per cost, its rule for dividing, the property's share ("Wertquote", "Miteigentumsanteil") and its part. To check: the share is the one in the land register; total times share is the part; the lines add up; the payments credited were made; the fund's balances follow from each other; what rose a lot since the year before. Costs divided by another rule, such as heating by use, are shown apart and never called wrong
  - Next to a Swiss property's costs, the flat 20% of its gross rent, as the higher one can be chosen each year. The rate depends on the canton
  - Payments into retirement money, and health insurance apart from other insurance
  - Marking a payment as needed for taxes, next to its category
  - What is missing also under "To check", and the figures as a table to copy
  - What counts where is checked against the official guides each year
- **Property:** the rest of the page "Properties", as decided under "Property" above: the German limit for index rents, once it is in force, then Swiss rents by the reference rate
- **Family balances** (built: ARCHITECTURE "Family and accounts"), still to come:
  - Repayments of a mortgage that one pays for another: they lower the other's debt, so they could count as a share like the interest. To decide first
  - A yearly statement says how much interest was paid, but not by which payments, such as for a loan paid back in equal monthly amounts. Somebody has to say who paid
  - Pica knows who paid only by the account's one holder, so a shared account needs an answer too
- **Company expenses** (built: ARCHITECTURE "Work expense"), still to come:
  - Receipts: each expense with its invoice or photo, once invoices are read, to hand in together with the month's list
  - Money a shop gave back, such as for a canceled hotel, lowers what the month cost. Today money that came in can only be marked as the employer's repayment
  - Paid back with the salary, as some employers do: a person chooses the salary. Once salary slips are read, they can show the part by themselves. To check with the first real ones: one payment for several months, or in another currency than the expense
- **Notifications:** in the app and on the phone, without names or amounts.
- **More data:** other insurance, a business as separate accounts.
- **Names of folders:** the owner chooses them, as a language or one by one, such as "Banks". To decide then: what happens to folders that are there, as Pica can't rename them.
- **Change history:** who changed what and when: account details, answers under "To check", imports taken back. Best before the others join, as earlier changes can't be reconstructed.
- **Profile pictures** for each person.
- **Fact sheets of funds that aren't ETFs:** no free official source by ISIN found on January 1, 2027.
- **Class of funds ESMA's register doesn't have:** OpenFIGI knows unlisted Swiss funds, but not what they invest in. The register also calls a fund of property shares shares, so that one has to be corrected by hand.
- **Link to an account's folder** in OneDrive, on the account's page. Pica knows only the IDs of files (see "Names and IDs"). To try with Claude: whether the connector names a folder's ID when a file is moved there, so that `confirm_move` can hand it in and Pica builds the link as for files. A family may move a folder, so the ID counts, never the name.
- **Pin and hide accounts:** pinned ones come first; closed or unwanted ones are hidden, but can be shown again. A hidden account still counts in the totals, so that none is too low unnoticed.
- **Deadlines** (built: ARCHITECTURE "Deadline"), still to come:
  - Also as notifications
  - When the import's key expires: Pica stores only its hash, so its last day comes with making keys in Pica ("Connection to Claude")
  - Typed in until contracts are read: the last day to cancel one, worked out from its end and notice period. Also for a time deposit or fixed rate that has to be canceled before its end
  - When an interest notice has to be paid, if banks don't simply debit it. To check with the first real ones
- **Emergency overview:** one page to print, for when somebody can't act: every account, insurance, pension, property and loan, where it is, whom to call and where the documents are. Not the plan for an attack on Pica ([EMERGENCY.md](EMERGENCY.md)).
  - Never passwords, codes or full account numbers, only where somebody keeps them, if that was typed in
  - Made when asked for, not stored, and dated. To decide: whether balances are on it
  - Contacts are personal data of others: skill `privacy-check`
- **Why the wealth changed:** between two days, per person or for all: saved from income, gains and losses of investments, debts paid back, new values of properties, exchange rates, and always a rest that Pica can't explain. The parts add up to the change.
  - Needs what went into and out of depots, as "Returns" does. Until then, saved money and gains can't be told apart
  - An account whose first statement is in between counts as new in Pica, not as a gain
- **Cash reserve:** how many months the cash would last: what is on accounts available at once, divided by a month's fixed costs, and also by all spending. Retirement money, investments and time deposits don't count. It names the months the costs are from, and sets no target.
- **Ideas:** monthly summary, budgets.
- **Last:** Claude as a personal finance advisor, through a second connection that can only read, with a key of its own, and is off by default. It gives the figures the pages show, never tenants, contacts or account numbers. Advice is Claude's and not Pica's, and what it reads leaves Pica: whoever turns it on is told so.
  Decided on January 1, 2027, as a stolen key or hidden instructions in a text could then reveal the finances:
  - **On its own:** never in the same session as the import, mail, the web or other tools that can send. Pica can't enforce that, so it says so where the connection is turned on.
  - **A database role of its own,** which can only read, and only chosen figures.
  - **Totals and categories first.** Payment texts only if switched on: others write them, so they can hold instructions.
  - **Access:** a key valid for a short time or a proper sign-in, with low limits.
  - **Control:** the owner sees a log of every query, can end access at once, and it ends by itself after some time.
