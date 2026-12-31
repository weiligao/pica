import Link from "next/link";
import { AppPage } from "@/app/components/AppPage";
import { heading } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { accountLine, accountName } from "@/lib/account-text";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).accounts.title };
}

type Account = Awaited<ReturnType<typeof accountsFor>>[number];

/** The viewer's own first, then each other person's, then those whose holder is still open. */
function byHolder(accounts: Account[], self: string) {
  const groups = new Map<string | null, { holder: Account["holder"]; accounts: Account[] }>();
  for (const account of accounts) {
    const key = account.holder?.id ?? null;
    const group = groups.get(key) ?? { holder: account.holder, accounts: [] };
    group.accounts.push(account);
    groups.set(key, group);
  }
  const rank = ({ holder }: { holder: Account["holder"] }) => {
    if (!holder) {
      return 2;
    }
    return holder.id === self ? 0 : 1;
  };
  return [...groups.values()].sort((a, b) => rank(a) - rank(b));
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
