import { notFound } from "next/navigation";
import { AccountForm } from "@/app/components/AccountForm";
import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { heading, hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { accountLine, accountName, describeChange, listNames } from "@/lib/account-text";
import { fill, formatDateTime, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { accountsFor, changesOf, peopleFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";

/** Not the account's name, which would stay in the browser's history. */
export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).accounts.account };
}

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { id } = await params;
  const account = (await accountsFor(user.id)).find((visible) => visible.id === id);
  if (!account) {
    notFound();
  }
  const people = await peopleFor(user.id);
  const names = new Map(people.map((person) => [person.id, person.name]));
  const changes = account.canChange ? await changesOf(user.id, account.id) : null;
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
      <div className="-mt-4 mb-8 text-sm break-words text-rock-600">
        <p>{accountLine(account, messages)}</p>
        <p>{fill(texts.managedBy, { name: account.manager })}</p>
      </div>
      <div className="space-y-10">
        {account.canChange ? (
          <AccountForm
            id={account.id}
            details={{
              name: account.name,
              type: account.type,
              visibility: account.visibility,
              holders: account.holders.map((holder) => holder.id),
            }}
            people={people.map((person) => ({ id: person.id, name: person.name }))}
            messages={messages}
          />
        ) : (
          <section className="space-y-3">
            <h2 className={heading}>{texts.editTitle}</h2>
            <dl className="space-y-3 text-sm break-words text-rock-800">
              {[
                [texts.type, messages.accountTypes[account.type]],
                [
                  texts.holders,
                  listNames(
                    account.holders.map(({ name }) => name),
                    messages,
                  ),
                ],
                [texts.visibility, texts[account.visibility]],
              ].map(([term, value]) => (
                <div key={term}>
                  <dt className="font-medium text-rock-900">{term}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <p className={hint}>{fill(texts.onlyManager, { name: account.manager })}</p>
          </section>
        )}
        {changes && (
          <section className="space-y-3">
            <h2 className={heading}>{texts.logTitle}</h2>
            {changes.length === 0 && <p className={hint}>{texts.log.empty}</p>}
            <ol className="space-y-4">
              {changes.map((change) => (
                <li key={change.id} className="border-l-2 border-rock-300 pl-4 text-sm break-words text-rock-800">
                  <p className="text-rock-600">
                    {fill(texts.log.by, {
                      name: change.by ?? texts.log.left,
                      date: formatDateTime(change.at, messages),
                    })}
                  </p>
                  {describeChange(change, names, messages).map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </AppPage>
  );
}
