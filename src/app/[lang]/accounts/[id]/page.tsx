import { notFound } from "next/navigation";
import { AccountForm } from "@/app/components/AccountForm";
import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { heading, hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { accountLine, accountName } from "@/lib/account-text";
import { fill, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { family } from "@/server/auth/users";

/** Not the account's name, which would stay in the browser's history. */
export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).accounts.account };
}

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { id } = await params;
  const account = (await accountsFor(user.id)).find((candidate) => candidate.id === id);
  if (!account) {
    notFound();
  }
  const { members } = await family();
  const { accounts: texts } = messages;
  return (
    <AppPage
      messages={messages}
      title={accountName(account, messages)}
      current="accounts"
      above={
        <BackLink href={localePath(locale, "/accounts")} className="mb-4 min-h-6">
          {texts.back}
        </BackLink>
      }
    >
      <p className="-mt-4 mb-8 text-sm break-words text-rock-600">{accountLine(account, messages)}</p>
      {user.isOwner ? (
        <AccountForm
          id={account.id}
          details={{ name: account.name, type: account.type, holder: account.holder?.id ?? null }}
          members={members}
          messages={messages}
        />
      ) : (
        <section className="space-y-3">
          <h2 className={heading}>{texts.editTitle}</h2>
          <dl className="space-y-3 text-sm break-words text-rock-800">
            {[
              [texts.type, messages.accountTypes[account.type]],
              [texts.holder, account.holder?.name ?? texts.holderOpen],
            ].map(([term, value]) => (
              <div key={term}>
                <dt className="font-medium text-rock-900">{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className={hint}>{fill(texts.onlyOwner, { name: members.find(({ isOwner }) => isOwner)?.name ?? "" })}</p>
        </section>
      )}
    </AppPage>
  );
}
