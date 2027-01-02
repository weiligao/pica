# Glossary

One name per thing, on the pages, in the docs and in the code. Look here before you write a text or name something. It holds only terms that are easily confused; for any other, the dictionaries in `src/lib/i18n/` count.

- **A new name** goes in here when somebody could choose another word for the same thing. A term that changes here changes in the dictionaries too.
- **"In the code"** is given where it differs from the English name. Those names stay until the code around them is rewritten anyway; new code uses the English name.
- **"Not"** lists words for the same thing that the texts don't use. `npm run lint:wording` catches those marked with *.

## Accounts and documents

| Term | What it means | German | Chinese | In the code | Not |
|---|---|---|---|---|---|
| Statement | A bank's list of an account's payments or holdings for a period | Auszug | 对账单 | | |
| Document | Any file Pica knows, also a statement | Dokument | 文件 | | |
| Balance | What is on an account on a day | Kontostand | 余额 | | Saldo* |
| Value | What an investment, a pension or a property is worth on a day | Wert | 价值, of a property 估值 | `worth` | Balance |
| Owner | Whose account it is | Inhaber | 持有人 | `holder` | Account holder*, Besitzer* |
| Who Pica belongs to | The person who hosts Pica and imports. Never just "the owner" on a page | Wem Pica gehört | | `owner`, `isOwner` | Admin |
| Person | Somebody in the family, in filters and lists | Person | 人员 | `user` | Member, except under "Family" |
| Payment | One line of a statement, in or out | Zahlung | 收支记录 | | Transaction |
| Transfer | Money between two accounts of the family | Übertrag | 转账 | | Umbuchung* |
| Category | What a payment is for | Kategorie | 类别 | | |
| Securities account | An account that holds investments | Depot | 证券账户 | `depot` | Custody account* |
| Investment | One share, bond or fund in a securities account or a Säule 3a | Anlage | 投资 | `holding`, `instrument` | Position |
| Time deposit | Money put aside until a day, at a fixed rate | Festgeld | 定期存款 | | Fixed deposit* |
| Dry run | The import checks everything and stores nothing | Probelauf | 试运行 | | Test run |
| Waiting | A file Pica couldn't import, until somebody decides | Wartet | 等待 | `pending` | |

## Money and figures

| Term | What it means | German | Chinese | In the code | Not |
|---|---|---|---|---|---|
| Wealth | Everything the family has, less its debts | Vermögen | 资产 | `assets` | Net worth* |
| Total | The sum of everything on the page | Alles zusammen | 总计 | | |
| Left | What remains after costs or mortgages | Bleibt, nach Abzug | 剩余 | | |
| Mortgage, loan | A debt with a property as security, and any other | Hypothek, Kredit | 房贷、贷款 | | Darlehen* |
| Open debt | What is still owed on a day | Offene Schuld | 未还债务 | | |
| Repayment | Money that reduces a debt | Rückzahlung | 还款 | | Tilgung* |
| Repayment plan | When which part of a debt is repaid. Banks say "amortization" | Amortisation | 还款计划 | `amortization` | |
| Recurring | Income or costs that come in the same rhythm | Regelmässig | 定期 | `regular` | |
| Work expenses | What somebody paid for their employer and gets back | Firmenspesen | 工作垫付 | `companyExpenses` | Company expenses* |
| Forecast | Where the money could go until and after retirement | Prognose | 预测 | | Projection |
| Estimate | A figure that isn't known for sure, such as in the forecast | Schätzung | 估计 | | |

## Checking

| Term | What it means | German | Chinese | In the code | Not |
|---|---|---|---|---|---|
| To check | The page with everything that needs an answer | Prüfen | 待核对 | `check` | |
| Question | Something Pica asks about an import | Frage | 问题 | `flag` | |
| Unusual payment | One that stands out by the rules for alerts | Auffällige Zahlung | 异常付款 | `suspicious` | Suspicious |
| Alert | What Pica points out by itself | Hinweis | 提醒 | | Warning |
| Deadline | A day before which somebody has to act | Termin | 期限 | | Frist |
| Undo | Take an import back | Rückgängig machen | 撤销 | | |
| Delete, remove | Delete: it is gone. Remove: it is only no longer listed or linked here | Löschen, entfernen | 删除、移除 | | |
| Passkey | The way to sign in, with the device's lock | Passkey | 通行密钥 | | |
| Recovery code | Signs in when the device is lost | Notfallcode | 恢复码 | | Wiederherstellungscode* |

## Pages whose address differs

| Page | Address |
|---|---|
| Overview | `/` |
| Allocation | `/assets` |
| Recurring | `/regular` |
| Within the family | `/family-balances` |
| Work expenses | `/company-expenses` |
| Change history | `/changes` |
