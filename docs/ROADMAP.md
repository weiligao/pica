# Roadmap

What comes next for Pica, with the decisions a later change needs. How things work today is in [ARCHITECTURE.md](ARCHITECTURE.md), what shipped when in the [changelog](../CHANGELOG.md).

**How this file is kept:** the rule is in [AGENTS.md](../AGENTS.md), "Roadmap".

## First version

1. **Try the import on a schedule:** by hand it works (see "Import"). Still open: does the routine start by itself, and how much of the plan's allowance does it use?
2. **Drop what is unused** since 0.4.0, once that version is live: the tables for groups, people, holders and changes, `accounts.user_id`, `accounts.visibility` and `invitations.group_id`.
3. **Real documents:** a few statements first, in a dry run, then imported.
   - Also first, a dry run with copies of about 20 of them (ARCHITECTURE "Dry run"), one or two of each kind and two months in a row of one account. What its report shows as difficult comes before the real import. It can't show pages and charts with the real figures, or whether renaming and moving work
4. **Money between family members:** the transfers are on `/family-balances`; what is still missing is "Family balances" under "Later".
5. **More kinds of assets and debts,** each with a view that suits it, as decided under "Investments, debts and pension funds". Next: time deposits, with interest rate and end date. Their statements can already be imported, like those of savings accounts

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
- **Sums that don't add up are never accepted.** This can't be switched off. A card bill's rounding counts only if the document prints both totals.
- **Rounded card bills:** tried only with a made-up one. To check with the first real ones: whether both totals are printed, and whether the next bill starts from the rounded total. If it starts from the exact one, it waits as pending.

### Connection to Claude

- **MCP, for imports only:** it can hand in documents and confirm moves. It can't show balances or payments, change settings or invite people.
- **A connection key instead of OAuth:** long and random, shown once, stored as a hash, valid for a limited time and removable with one tap. A complete sign-in service would be more code to keep safe than one connection needs.
- **The user's own Claude subscription:** Pica holds no AI key and calls no AI service.

### Currencies

- **Amounts over time,** such as balances: each with the rate of its day, or of the last working day before it. The rates since December 31, 2024 are stored.
- **Transfers between two currencies** aren't recognized yet, as the amounts differ. To decide with real ones: how far the bank's rate may be from that of the day.
- **Vercel Schedules** replaces cron jobs, which Vercel calls legacy since December 2026. It was still in beta on January 1, 2027, and a deployment that uses it fails unless the team has it. Once it is open to all, the job can move without a secret: a function only Vercel can call.

### Investments, debts and pension funds

Decided on January 1, 2027, without real documents: try one of each kind before building its part. Depots, pillar 3a accounts in funds, pension funds from work, life insurance, Riester contracts, mortgages and loans are built (ARCHITECTURE "Holdings", "Values" and "Loans") and tried only with made-up ones. To check with the first real ones:

- **Prices:** whether each position has units and a price. If not, every statement leads to a question.
- **Cash:** whether it is listed without a number though its account has statements of its own. Pica would count it twice, and can only tell if Claude reads the number.
- **Rates** for 100 units, as for yen: for now treated as if none were printed.
- **Pension fund certificates:** which figures are for the year before its day and which for the year ahead: only the former are read. Whether each forecast prints the interest it assumes, and says if it is guaranteed. Whether the age is printed as a number: without it, the pension is left out.
- **Numbers of contracts and members:** whether one is printed in full, and never only the AHV number. An account first recognized by its holder's name, as no number was printed, doesn't get a number later: a document with one makes a new account.
- **Life insurance:** whether the surplus is in the surrender value or next to it.
- **Riester contracts:** whether allowances are for the year, and not since the start.
- **Mortgages and loans:**
  - Whether one notice has several parts ("Tranchen") with numbers of their own. Such a file waits as pending (see "Several accounts in one document")
  - Whether the days are printed, and not only from when to when. Without them, every notice leads to a question
  - Whether the debt is the one before the repayment, and a notice and a yearly statement for the same day agree. Pica keeps one of them per day, the other is a duplicate or waits
  - Whether rates that change every day (SARON) are printed as one average, and the margin with them. Without one rate, the interest can't be checked, and the notice leads to a question
  - How borrowers and their shares are printed, such as "je zur Hälfte", which Pica doesn't take as a share
  - For a loan with constant payments, as usual in Germany: whether its debt follows the plan to within 5 cents per payment, as banks count days and round differently
  - Not planned: indirect amortization, through a pledged pillar 3a. Decided by Weili on January 1, 2027, as the family has none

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

- **Retirement money** counts, but stays recognizable: in the spread by kind of account, each of its three types is a part of its own, also a 3a in ETFs.
- **By class:** pension funds and life insurance are a part of their own, as they don't say what they invest in.
- **Mortgages** count as debts once their property has a value in Pica, and until then in no sum: Claude's choice, open for Weili to decide otherwise. `wealthFor` in `src/server/accounts.ts` decides it.

### Property

Designed on January 1, 2027. Properties with their shares, values, mortgages, payments and yearly figures are built (ARCHITECTURE "Properties"), what follows is still to come. Nothing here comes from the import at first: people type it in.

**On `/properties/[id]`,** in this order, each part only if there is something in it:

1. Value, mortgages and shares (built)
2. Rent of the last 12 months, and what is left of it (built)
3. Tenancies today, each with its tenant, since when, rent, what the rules allow now, the difference, and the deposit. Earlier ones only after a tap on "Frühere Mietverhältnisse anzeigen"
4. Costs per year and the renewal fund (built)
5. Documents and contacts

**Tables,** each row with an ID. What changes over time is a new row with its first day, never an overwritten one, so that any past day can be worked out:

| Table | Holds |
|---|---|
| `tenancies` | First and last day, and the tenant's name, phone and e-mail |
| `deposits` | Per tenancy: amount agreed, the bank, whether the account is in the tenant's name, the days it was paid and returned, and its latest known balance with its day |
| `rents` | Per tenancy, property and first day: net rent, advance on additional costs, and what the rent is based on ("Rent increases" below) |
| `contacts` | Of a property: name, phone, e-mail and role, `manager` ("Hausverwaltung") or `tenant_finder` ("Mietervermittlung") |

- **Links:** a document gets an optional `property_id`.
- **Flat and parking space,** decided by Weili on January 1, 2027: each is a property and can be rented out by itself, to the same tenant or different ones. So one tenancy can have several properties, each with its own rent, and one deposit.
- **Access:** everybody reads and changes them, as with accounts. Row-level security as everywhere.

**Value:** the latest one typed in counts, without any change by Pica.

- **No price index in the figures,** Claude's suggestion and open for Weili to decide otherwise: the Swiss one (IMPI, quarterly, by five types of municipality) and the German one (Häuserpreisindex, quarterly, by type of district) describe the average home. The Federal Statistical Office says that its model isn't meant for valuing single homes and rejects that use. So the index is only a hint next to an old estimate: "Seither sind die Preise im ganzen Land um 6 % gestiegen".
- **No valuation service:** it would get the address and details of the home. Somebody can use one and type in its result.
- **For taxes,** the official tax value is another figure and never the market value: it comes with "Taxes".

**Shares:** rent and costs are to be split by the shares on their day, like the value. So far the page shows them only for the whole property; each person's part comes with the family balances.

- **Somebody who joins later** and was named as an owner before: for now the shares are set again by hand. To build if it happens: joining as one of those named.
- **A mortgage moves to another property,** as when a home is sold and the next one bought, asked for by Weili on January 1, 2027. For now it can be taken off the one and assigned to the other, but Pica doesn't keep which it was for before. To build: a first and a last day in `mortgage_properties`, so that past days keep the earlier property. The mortgage stays the same account with its statements.
- **Sold:** for now, a new share from the day of the sale gives all of it to somebody outside the family, and the property stays in the list. To build with the first sale: a last day, and the price.

**What is left of the rent** is built (ARCHITECTURE "Properties"). Still open:

- **A deposit** is owed back and is no income, see "Deposits".
- **One rent for a flat and its space,** which Weili's tenants usually pay together (January 1, 2027): divided by the parts somebody types in for the payee (`weight`). Once a tenancy has a rent for each property, its payments are to be divided by those of their day, and the typed parts stay for other payments.
- **Assigned while importing:** Claude could suggest the property. Not before the import is tried with real documents.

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

### Taxes

Designed on January 1, 2027, open for Weili to decide otherwise. Nothing is built yet. Pica prepares figures with their source; it calculates no tax, doesn't say what can be deducted, and sends nothing.

**Tax residency,** suggested by Weili: per person in the profile, as it can change.

- **Table `tax_residencies`:** person, first day, country (`CH`, `DE`, `other`) and, for Switzerland, the canton, as forms and property values differ. A move is a new row with its first day, never an overwritten one. Only typed in, never guessed from a bank or an address.
- **The person says it, Pica doesn't judge it.** With a home in both countries, the treaty decides by several criteria in turn (Art. 4 para. 2), and Germany can still tax somebody in full who counts as resident in Switzerland (Art. 4 para. 3). So a second answer is stored with the row: whether there is a home in the other country too. If so, the page says that an expert should look at it.
- **Which returns somebody needs** isn't stored but worked out per year: one for each country they lived in on any day, and one for each country where they own part of a property. Each shows why.
- **Moved during the year:** each country taxes in full only for the time somebody lived there (treaty, Art. 4 para. 5). Income is split by its day, and the balances of the day of the move are needed besides those of December 31.
- **Couples:** Switzerland adds up the income of spouses (Art. 9 DBG), and in Germany they can file together. So each person can name whom they file with, per year and country. The page then shows both, each with their own figures, and the sum.
- **Owners without access to Pica** have no residency and no page; their shares stay visible on the property.
- **Privacy:** residency and filing together are new personal data: skill `privacy-check`. Everybody in the family sees them, like everything else.

**A property belongs in two returns** if its owner lives in the other country:

| Owner lives in | Property in | In the country of the property | In the country of residence |
|---|---|---|---|
| Switzerland | Germany | Taxed there (treaty, Art. 6) | Exempt, but counts for the tax rate (Art. 24 para. 2 no. 1) |
| Germany | Switzerland | Taxed there, income and wealth (Art. 6 and 22) | Taxed too, and the Swiss tax is credited (Art. 24 para. 1 no. 3) |

- So its figures are shown in both, in the currency of each, and the Swiss tax paid on it is a figure for the German return.
- **Somebody abroad with a Swiss property** is taxed in Switzerland only on that, but the canton of Zurich sets the rate by all income and wealth. So their Swiss return needs all figures too, also debts and their interest, which cantons divide by where the assets are.

**Figures per calendar year and person:**

| Figure | Switzerland | Germany | In Pica today | Missing |
|---|---|---|---|---|
| Account balances on December 31 | Yes | No | If a statement ends that day | A statement that ends then |
| Interest received | Yes | Yes | Only as payments, without a category of their own | Bank's tax certificate |
| Securities on December 31 | Yes, at the official tax value | Only units and prices of funds, see below | Units, price and value, if the statement is of that day | Official value, from the certificate |
| Dividends and payouts of funds | Yes | Yes | No, only the filed documents | Certificate |
| Gains from sales | No, if private (Art. 16 para. 3 DBG) | Yes | No | Certificate |
| Tax already withheld | Yes, to get it back | Yes | No | Certificate |
| Debts on December 31 | Yes | No | If a notice is of about that day | The bank's yearly statement |
| Interest on debts | Yes, all | Only for what is rented out | Yes, from the notices, by days | What was paid in the year, as the certificate says |
| Rent received | Yes | Yes, with additional costs paid by the tenant as income of their own | Yes, per property and share | Advance on additional costs apart from the rent |
| Upkeep, insurance, management | Yes, or a flat rate (Art. 32 DBG) | Yes; what goes into the renewal fund only once it is spent | Partly: one category, `property_upkeep`, and `fund_paid` | Finer categories, and what the manager spent from the fund |
| Official tax value and imputed rent | Yes, see below | No | No | Typed in from the canton's letter |
| Depreciation of the building | No | Yes | No | Typed in: day and price of the purchase with its costs, the land's part, year of completion |
| Salary and what was deducted | Yes | Yes | Only what was paid out | Yearly salary certificate |
| Paid into pillar 3a or the pension fund | Yes | Not found, see below | Partly: `paid_in`, but the year may not be the calendar year | The provider's certificate |
| Pensions received | Yes | Yes | Only as payments | Certificate |
| Health insurance, medical costs, donations, childcare, work costs | Yes, each with its own rules | Yes, with others | Medical costs and insurance as categories | Somebody marks the payment, see below |

**How the missing ones get in,** each figure with its source, and the better one first:

1. **Certificates,** read by Claude like other documents: of a bank or depot, a loan, a 3a or pension fund, and a salary. Table `tax_figures`: document, year, country, person or account, a fixed key such as `interest_received`, amount and currency. They are already filed as `tax_certificate`, so Claude can find and read them again.
   - Never part of a balance or total. If Pica has the same figure, both are shown, and a difference is asked about under "Prüfen".
   - In Switzerland many banks give an "E-Steuerauszug", whose barcode the tax programs of the cantons read by themselves. Then the page only says that it is there and compares the totals. Pica doesn't read the barcode.
2. **Typed in,** for what changes rarely: about a property, in a table with the first day from which each figure counts.
3. **Worked out from payments,** always called that, as a certificate counts more.
4. **Marked by a person:** a payment can be marked as needed for taxes, with a kind such as donation or work costs, next to its category, as for work expenses. So no new categories are needed; Weili decided against one for donations.

**What needs care:**

- **Currency:** Swiss returns use the year-end and average rates of the Federal Tax Administration's list. In Germany the rate of the day money came or went counts, for a Swiss salary the European Central Bank's monthly or a yearly average one. Pica has the European Central Bank's, per day. So the original amount is always shown, and a converted one names its rate. To add with the page: the Swiss year-end and average rates, typed in or stored once a year.
- **Funds in a depot outside Germany,** held by somebody who files there: the German return asks for a yearly advance amount ("Vorabpauschale"), unless the bank states it. It counts on the first working day of the next year, so the one for 2025 belongs in the return for 2026. Pica gives units, prices at the start and end of the year and payouts, and doesn't calculate it.
- **Imputed rent ends on January 1, 2029,** decided by the Federal Council on April 1, 2026. From then on, costs count only for what is rented out, and interest only by the share of Swiss property that is rented out in all assets ([text of the law](https://www.fedlex.admin.ch/eli/fga/2025/23/de)). So which figures are asked for depends on the year: a list per country and year in code, like `CATEGORIES`.
- **Limits change each year,** such as for pillar 3a: 7'258 francs for 2026 with a pension fund. They are shown with year and source, as a hint. Since 2026, missed years from 2025 on can be paid in later (Art. 7a BVV 3); for that, Pica needs what was paid in each year.

**The page:** one per person, year and country, from the overview. At the top what is still missing, with where to get it, then the figures by topic in the order of the country's forms, each with its source and a link to it. It can be printed and copied as a table.

**Build order,** one PR each:

1. Residency in the profile, and the page with what Pica has and what is missing. No change to the import
2. What is typed in about a property, and finer categories for its costs
3. Certificates of banks, depots and loans, then of 3a, pension funds and salaries ("Salary slips" under "Later" uses the same)
4. Marking payments for taxes

Step 1 already helps for 2026: the German return is due on July 31, 2027 without a tax advisor (§ 149 AO); in Switzerland each canton sets the day.

**What was checked** on January 1, 2027:

- **Read in the official text:**
  - Law: the [treaty between both countries](https://www.fedlex.admin.ch/eli/cc/1972/3075_3128_2910/de) (Art. 4, 6, 22, 24), [DBG](https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de) (Art. 3 to 6, 8, 9, 16, 20, 21, 32, 33, 40), [StHG](https://www.fedlex.admin.ch/eli/cc/1991/1256_1256_1256/de) (Art. 13 and 14), [BVV 3](https://www.fedlex.admin.ch/eli/cc/1985/1778_1778_1778/de) (Art. 7 to 8) and the law on imputed rent
  - Guides: [ELSTER's help for 2025](https://www.elster.de/eportal/helpGlobal?themaGlobal=help_est_ufa_10_2025) on rents, upkeep, depreciation, funds and rates; the Federal Tax Administration on [tax values](https://www.estv.admin.ch/de/kurslisten-ictax) and the [date in 2029](https://www.estv.admin.ch/de/newnsb/yGTqBPowRqyVh0zPokW-q); the canton of Zurich on [securities and rates](https://www.zh.ch/de/steuern-finanzen/steuern/steuern-natuerliche-personen/wertschriften-verrechnungssteuer.html) and on [moving and property](https://www.zh.ch/de/steuern-finanzen/steuern/treuhaender/steuerbuch/steuerbuch-definition/zstb-49-3.html)
- **Only found by search,** so read before building: German laws themselves, as gesetze-im-internet.de refuses cloud sessions, among them § 149 AO; how cantons divide debts; the limit for 3a and from which year missed payments count.
- **Not found:** how Germany treats payments into a 3a or Swiss pension fund, and money from a 3a (pensions and capital from a foreign employer's fund have lines of their own in the form); the German forms for 2026; other cantons. Cross-border commuters have rules of their own (treaty, Art. 15a) and aren't planned for.

### Names and IDs

- **Files:** known by their OneDrive ID, and by their fingerprint if that is lost, for example after a move to another storage. Name and folder can change at any time.
- **Links to OneDrive:** built by Pica from the file's ID, not taken from Claude. Still to try with a real file.
- **Categories, account and document types:** a fixed key such as `cash_account`, shown in each person's language.
- **Names people choose,** such as an account's: text on a record with an ID, the same in every language.
- **Several accounts in one document:** pending for now, as it can only be filed in one place. To decide with the first real one, probably a bank's overview of all assets ("Vermögensausweis"). `statements` already allows several per document.
- **File and folder names** have only one language, English, and no holder: that is open when an account's first statement is filed, and files don't move again.

### Family and privacy

- **Pica is made for one family,** not for any: no groups, private or joint accounts, roles, rules or dashboards to put together oneself, other storages or other AI assistants. Whoever hosts it sees everything anyway. Others can copy and adapt it.

- **The menu** is full. "Prüfen" is reached from the overview, "Familie" from the profile.
- **The security review is repeated** whenever sign-in, access or the import changes.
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
- **Payments that stand out** (ARCHITECTURE "Payment that stands out"): Claude chose the limits on January 1, 2027, without real statements. To check with the first ones: how many ordinary payments stand out, and whether banks print a payee always the same way, as another spelling looks like somebody new, or like a regular payment that stopped. The family can change the limits on `/check/rules`.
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
- **Taxes:** a page per person, year and country with the figures for the return in Switzerland and Germany, as decided under "Taxes" above.
  - A list of what is missing or often forgotten, such as invoices for upkeep or insurance premiums, also under "Prüfen"
  - Certificates are compared with the values and loan interest Pica has; they don't count as a value themselves
  - It collects figures and doesn't fill in or send a return. What counts where, with property in both countries, is checked against the official guides each year
- **Property:** the rest of the page "Immobilien", as decided under "Property" above. One PR each, in this order:
  1. Payments assigned to a property, yearly costs and the renewal fund, and what is left of the rent
  2. Tenancies and rent increases
  3. Contacts and links to documents
- **Family balances:** between each two people, what one has paid or received for the other, and what is left after both directions. Worked out from the payments and the ownership shares, not stored.
  - Somebody pays what is another's, such as the interest on their mortgage or upkeep of their share: a payment from the one to the other
  - Somebody receives what is another's, such as the whole rent of a shared property: they owe the others their shares
  - A transfer between the two settles it
  - Each is one more flow from one person to the other in `src/lib/family-balances.ts`, which has only the transfers now. Rent somebody keeps for an owner is a flow from the owner. Once all are in, the page can say who owes whom
  - Both count as owed until somebody marks a payment as a gift
  - Needs the accounts of everyone involved in Pica, and payments assigned to a property or mortgage. Pica knows who paid only by the account's one holder, so a shared account needs an answer too
- **Company expenses** (built: ARCHITECTURE "Work expense"), still to come:
  - Receipts: each expense with its invoice or photo, once invoices are read, to hand in together with the month's list
  - Money a shop gave back, such as for a canceled hotel, lowers what the month cost. Today money that came in can only be marked as the employer's repayment
  - Paid back with the salary, as Weili's employer does (January 1, 2027): a person chooses the salary. Once salary slips are read, they can show the part by themselves. To check with the first real ones: one payment for several months, or in another currency than the expense
- **Notifications:** in the app and on the phone, without names or amounts.
- **More data:** other insurance, a business as separate accounts.
- **Languages:** English and Simplified Chinese besides German, chosen by each person. The privacy and legal pages stay in German.
- **Names of folders:** the owner chooses them, as a language or one by one, such as "Banks". Asked for by Weili on January 1, 2027. To decide then: what happens to folders that are there, as Pica can't rename them.
- **Change history:** who changed what and when: account details, answers under "Prüfen", imports taken back. Best before the others join, as earlier changes can't be reconstructed.
- **Profile pictures** for each person.
- **Fact sheets of funds that aren't ETFs:** no free official source by ISIN found on January 1, 2027.
- **Class of funds ESMA's register doesn't have:** OpenFIGI knows unlisted Swiss funds, but not what they invest in. The register also calls a fund of property shares shares, so that one has to be corrected by hand.
- **Link to an account's folder** in OneDrive, on the account's page. Pica knows only the IDs of files (see "Names and IDs"). To try with Claude: whether the connector names a folder's ID when a file is moved there, so that `confirm_move` can hand it in and Pica builds the link as for files. A family may move a folder, so the ID counts, never the name.
- **Pin and hide accounts:** pinned ones come first; closed or unwanted ones are hidden, but can be shown again. A hidden account still counts in the totals, so that none is too low unnoticed.
- **Deadlines in one place:** what has to be done by when, soonest first, with the document it comes from. This and the next three were agreed with Weili on January 1, 2027.
  - From Pica: when a fixed rate ends (`terms.fixed_until`), the last day to pay into a 3a, a planned repayment, when the import's key expires, and when a tax return is due
  - Typed in, until contracts are read: the last day to cancel an insurance or contract, worked out from its end and notice period
  - Each is a record with an ID and how long before to remind. First shown on the overview, later also as notifications
- **Emergency overview:** one page to print, for when somebody can't act: per person every account, insurance, pension, property and loan, where it is, whom to call, and where the documents are. Not the plan for an attack on Pica ([EMERGENCY.md](EMERGENCY.md)).
  - Never passwords, codes or full account numbers; it says where somebody keeps them, if they typed that in
  - Made when asked for and not stored; with its date, as a printed page gets old. To decide: whether balances are on it
  - Contacts are personal data of others: skill `privacy-check`
- **Why the wealth changed:** between two days, per person or for all: saved from income, gains and losses of investments, debts paid back, new values of properties, exchange rates, and a rest that Pica can't explain, always shown. The parts add up to the change.
  - Needs what went into and out of depots, as "Returns" does. Until then, saved money and gains can't be told apart
  - An account whose first statement is in between is named as new in Pica, not as a gain
- **Cash reserve:** how many months the family could live on its cash, per person and for all: what is on accounts available at once, divided by a month's fixed costs, and also by all spending.
  - Needs the fixed costs. Retirement money, investments and time deposits don't count
  - It gives no target, and says from which months the costs are
- **Ideas:** monthly summary, budgets.
- **Last:** Claude as a personal finance advisor, through a second connection that can only read, with a key of its own, and is off by default. It gives the figures the pages show, never tenants, contacts or account numbers. Advice is Claude's and not Pica's, and what it reads leaves Pica: whoever turns it on is told so.
  Decided on January 1, 2027, as a stolen key or hidden instructions in a text could then reveal the finances:
  - **On its own:** never in the same session as the import, mail, the web or other tools that can send. Pica can't enforce that, so it says so where the connection is turned on.
  - **A database role of its own,** which can only read, and only chosen figures.
  - **Totals and categories first.** Payment texts only if switched on: others write them, so they can hold instructions.
  - **Access:** a key valid for a short time or a proper sign-in, with low limits.
  - **Control:** the owner sees a log of every query, can end access at once, and it ends by itself after some time.
