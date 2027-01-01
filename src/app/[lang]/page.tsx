import Link from "next/link";
import { Amount } from "@/app/components/Amount";
import { AppPage } from "@/app/components/AppPage";
import { heading, hint, list } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { byHolder, totals } from "@/lib/family";
import { fill, formatDate, getMessages, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { lastImport, toCheck } from "@/server/figures";

/** Here too, or an unknown address such as "/nothing-here" has the home page's title. */
export async function generateMetadata() {
  await pageLocale();
  return {};
}

/** What to expect, while nothing is imported. */
function FirstSteps({ messages: { home } }: { messages: Messages }) {
  return (
    <div className="mb-8">
      <p className="leading-relaxed text-rock-700">{home.intro}</p>
      <h2 className="mt-8 mb-3 font-semibold text-rock-900">{home.stepsTitle}</h2>
      <ol className="space-y-3">
        {home.steps.map((step, i) => (
          <li key={step} className="flex gap-3 rounded-md border border-rock-200 bg-surface p-4 text-rock-700">
            <span aria-hidden="true" className="font-bold text-glacier-600 tabular-nums">
              {i + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </div>
  );
}

export default async function HomePage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { home } = messages;
  const accounts = (await accountsFor(user.id)).filter(({ balance }) => balance !== null);
  const { questions, waiting, missing } = await toCheck(user.id);
  const open =
    questions.length + waiting.length + missing.filter(({ ranges }) => ranges.some(({ isOld }) => !isOld)).length;
  const importedAt = await lastImport(user.id);
  return (
    <AppPage messages={messages} title={fill(home.title, { name: user.name })} current="home">
      {accounts.length === 0 && <FirstSteps messages={messages} />}
      <div className="space-y-8">
        {open > 0 && (
          <Link
            href={localePath(locale, "/check")}
            className="flex min-h-14 items-center justify-between gap-3 rounded-md border border-glacier-300 bg-surface px-4 py-3 font-medium text-glacier-900 hover:bg-rock-100"
          >
            {open === 1 ? home.checkOne : fill(home.checkMany, { count: String(open) })}
            <span aria-hidden="true">→</span>
          </Link>
        )}
        {accounts.length > 0 && (
          <section className="space-y-3">
            <h2 className={heading}>{home.totalTitle}</h2>
            <p className="text-2xl font-bold text-rock-900">
              {totals(accounts).map(({ currency, sum }) => (
                <span key={currency} className="block">
                  <Amount amount={sum} currency={currency} messages={messages} />
                </span>
              ))}
            </p>
            <dl className={`${list} text-sm`}>
              {byHolder(accounts, user.id).map(({ holder, accounts: own }) => (
                <div key={holder?.id ?? "open"} className="flex justify-between gap-3 px-4 py-3 text-rock-800">
                  <dt className="min-w-0 break-words">{holder?.name ?? messages.accounts.holderOpenTitle}</dt>
                  <dd className="text-right font-medium text-rock-900">
                    {totals(own).map(({ currency, sum }) => (
                      <span key={currency} className="block">
                        <Amount amount={sum} currency={currency} messages={messages} />
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            <p className={hint}>{home.totalHint}</p>
          </section>
        )}
        {importedAt && <p className={hint}>{fill(home.lastImport, { date: formatDate(importedAt, messages) })}</p>}
      </div>
    </AppPage>
  );
}
