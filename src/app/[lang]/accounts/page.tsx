import Link from "next/link";
import { AppPage } from "@/app/components/AppPage";
import { heading } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { accountLine, accountName, listNames } from "@/lib/account-text";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { accountsFor, peopleFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).accounts.title };
}

type Account = Awaited<ReturnType<typeof accountsFor>>[number];

/** Accounts with the same holders together: the viewer's own, then each other person's, then joint ones. */
function byHolders(accounts: Account[], self?: string) {
  const groups = new Map<string, { holders: Account["holders"]; accounts: Account[] }>();
  for (const account of accounts) {
    const key = account.holders.map(({ id }) => id).join();
    const group = groups.get(key) ?? { holders: account.holders, accounts: [] };
    group.accounts.push(account);
    groups.set(key, group);
  }
  const rank = ({ holders }: { holders: Account["holders"] }) =>
    holders.length === 1 && holders[0]?.id === self ? 0 : holders.length;
  return [...groups].sort(([, a], [, b]) => rank(a) - rank(b));
}

export default async function AccountsPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const groups = byHolders(await accountsFor(user.id), (await peopleFor(user.id)).find(({ isSelf }) => isSelf)?.id);
  return (
    <AppPage messages={messages} title={messages.accounts.title} current="accounts">
      <p className="mb-8 text-sm text-rock-600">
        {groups.length > 0 ? messages.accounts.intro : messages.accounts.empty}
      </p>
      <div className="space-y-8">
        {groups.map(([key, { holders, accounts }]) => (
          <section key={key} className="space-y-3">
            <h2 className={`${heading} break-words`}>
              {listNames(
                holders.map(({ name }) => name),
                messages,
              )}
            </h2>
            <ul className="divide-y divide-rock-200 rounded-md border border-rock-200 bg-surface">
              {accounts.map((account) => (
                <li key={account.id}>
                  <Link
                    href={localePath(locale, `/accounts/${account.id}`)}
                    className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-rock-100"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium break-words text-rock-900">
                        {accountName(account, messages)}
                      </span>{" "}
                      <span className="block text-sm break-words text-rock-600">{accountLine(account, messages)}</span>
                    </span>
                    {account.visibility === "private" && (
                      <span className="shrink-0 rounded-full border border-rock-300 px-2.5 py-0.5 text-xs text-rock-700">
                        {messages.accounts.private}
                      </span>
                    )}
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
