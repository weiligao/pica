import { AccountRow } from "@/app/components/AccountRow";
import { Amount } from "@/app/components/Amount";
import { heading, hint, list } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { byBank, byHolder } from "@/lib/family";
import { fill, formatDay, getMessages } from "@/lib/i18n";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { deadlinesFor } from "@/server/deadlines";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).accounts.title };
}

export default async function AccountsPage() {
  const locale = await pageLocale();
  const user = await requireUser();
  const messages = getMessages(locale);
  const groups = byHolder(await accountsFor(user.id), user.id);
  const ends = new Map(
    (await deadlinesFor(user.id)).flatMap(({ kind, account, day }) =>
      kind === "time_deposit" ? [[account.id, day] as const] : [],
    ),
  );
  return (
    <SignedInPage
      user={user}
      messages={messages}
      title={messages.accounts.title}
      note={groups.length > 0 ? messages.accounts.intro : undefined}
      current="accounts"
    >
      {groups.length === 0 && <p className={hint}>{messages.accounts.empty}</p>}
      <div className="space-y-8">
        {groups.map(({ holder, accounts }) => (
          <section key={holder?.id ?? "open"} className="space-y-3">
            <h2 className={`${heading} break-words`}>{holder?.name ?? messages.accounts.holderOpenTitle}</h2>
            <div className={list}>
              {byBank(accounts).map(({ id, name, accounts: atBank }) => (
                <div key={id}>
                  <h3 className="border-b border-rock-200 bg-rock-100 px-4 py-1.5 text-sm font-semibold break-words text-rock-800">
                    {name}
                  </h3>
                  <ul className="divide-y divide-rock-200">
                    {atBank.map((account) => (
                      <AccountRow
                        key={account.id}
                        account={{ ...account, bank: null }}
                        note={
                          ends.has(account.id)
                            ? fill(messages.timeDeposit.ends, { day: formatDay(ends.get(account.id) ?? "", messages) })
                            : undefined
                        }
                        messages={messages}
                      >
                        {account.balance === null || account.balanceDay === null ? (
                          <span className="text-sm text-rock-600">{messages.accounts.noBalance}</span>
                        ) : (
                          <>
                            <span className="block font-medium text-rock-900">
                              <Amount amount={account.balance} currency={account.currency} messages={messages} />
                            </span>{" "}
                            <span className="block text-sm text-rock-600">
                              {formatDay(account.balanceDay, messages)}
                            </span>
                          </>
                        )}
                      </AccountRow>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </SignedInPage>
  );
}
