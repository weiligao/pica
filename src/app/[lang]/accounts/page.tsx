import Link from "next/link";
import { Amount } from "@/app/components/Amount";
import { AppPage } from "@/app/components/AppPage";
import { heading, list } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { accountLine, accountName } from "@/lib/account-text";
import { byHolder } from "@/lib/family";
import { formatDay, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).accounts.title };
}

export default async function AccountsPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const groups = byHolder(await accountsFor(user.id), user.id);
  return (
    <AppPage messages={messages} title={messages.accounts.title} current="accounts">
      <p className="mb-8 text-sm text-rock-600">
        {groups.length > 0 ? messages.accounts.intro : messages.accounts.empty}
      </p>
      <div className="space-y-8">
        {groups.map(({ holder, accounts }) => (
          <section key={holder?.id ?? "open"} className="space-y-3">
            <h2 className={`${heading} break-words`}>{holder?.name ?? messages.accounts.holderOpenTitle}</h2>
            <ul className={list}>
              {accounts.map((account) => (
                <li key={account.id}>
                  <Link
                    href={localePath(locale, `/accounts/${account.id}`)}
                    className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 px-4 py-3 hover:bg-rock-100"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium break-words text-rock-900">
                        {accountName(account, messages)}
                      </span>{" "}
                      <span className="block text-sm break-words text-rock-600">{accountLine(account, messages)}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      {account.balance === null || account.balanceDay === null ? (
                        <span className="text-sm text-rock-600">{messages.accounts.noBalance}</span>
                      ) : (
                        <>
                          <span className="block font-medium text-rock-900">
                            <Amount amount={account.balance} currency={account.currency} messages={messages} />
                          </span>{" "}
                          <span className="block text-sm text-rock-600">{formatDay(account.balanceDay, messages)}</span>
                        </>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </AppPage>
  );
}
