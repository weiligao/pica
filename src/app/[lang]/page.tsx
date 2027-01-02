import { AppPage } from "@/app/components/AppPage";
import { DryRunBanner } from "@/app/components/DryRunBanner";
import { Explained } from "@/app/components/Explained";
import { MortgagesLine } from "@/app/components/Mortgages";
import { RowLink } from "@/app/components/RowLink";
import { heading, hint, list } from "@/app/components/styles";
import { Total } from "@/app/components/Total";
import { pageLocale } from "@/app/page-locale";
import { inOneCurrency } from "@/lib/currency";
import { byHolder, totals } from "@/lib/family";
import { fill, formatDate, formatDay, getMessages, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { balances } from "@/lib/spread";
import { wealthFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { balanceAlertsFor } from "@/server/balance-alerts";
import { latestRates, totalsCurrencyOf } from "@/server/currencies";
import { lastImport, toCheck } from "@/server/figures";
import { currentDryRun } from "@/server/import/dry-run";
import { suspiciousPayments } from "@/server/suspicious";
import { contactsToDelete } from "@/server/tenancies";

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
  const wealth = (await wealthFor(user.id)).filter(({ balance }) => balance !== null);
  const counted = wealth.filter(({ counts }) => counts);
  const mortgages = wealth.filter(({ counts }) => !counts);
  const sums = totals(counted);
  const groups = byHolder(counted, user.id).map((group) => ({ ...group, sums: totals(group.accounts) }));
  const currency = await totalsCurrencyOf(user.id);
  const rates = await latestRates();
  const converted = inOneCurrency(
    groups.map((group) => balances(group.accounts)),
    currency,
    rates,
  );
  const convertedMortgages = inOneCurrency([balances(mortgages)], currency, rates);
  const needsRates = [...sums, ...totals(mortgages)].some((sum) => sum.currency !== currency);
  const { questions, waiting, missing } = await toCheck(user.id);
  const open =
    questions.length +
    (await suspiciousPayments(user.id)).length +
    (await balanceAlertsFor(user.id)).filter(({ isReached }) => isReached).length +
    waiting.length +
    missing.filter(({ ranges }) => ranges.some(({ isOld }) => !isOld)).length +
    (await contactsToDelete(user.id)).length;
  const isDryRun = (await currentDryRun()) !== null;
  const importedAt = await lastImport(user.id);
  return (
    <AppPage messages={messages} title={fill(home.title, { name: user.name })} current="home">
      {isDryRun && <DryRunBanner messages={messages} />}
      {wealth.length === 0 && <FirstSteps messages={messages} />}
      <div className="space-y-8">
        {(open > 0 || wealth.length > 0) && (
          <RowLink href={localePath(locale, "/check")}>
            {open === 0 && home.checkNone}
            {open === 1 && home.checkOne}
            {open > 1 && fill(home.checkMany, { count: String(open) })}
          </RowLink>
        )}
        {wealth.length > 0 && (
          <section className="space-y-3">
            <h2 className={heading}>
              <Explained title={home.totalTitle} closeLabel={messages.common.close}>
                <p>{home.totalHint}</p>
                {needsRates && converted && rates && (
                  <p>{fill(home.converted, { currency, date: formatDay(rates.day, messages) })}</p>
                )}
              </Explained>
            </h2>
            <p className="text-2xl font-bold text-rock-900">
              <Total sums={sums} converted={converted?.total ?? null} currency={currency} messages={messages} />
            </p>
            <dl className={`${list} text-sm empty:hidden`}>
              {groups.map(({ holder, sums: own }, i) => (
                <div key={holder?.id ?? "open"} className="flex justify-between gap-3 px-4 py-3 text-rock-800">
                  <dt className="min-w-0 break-words">{holder?.name ?? messages.accounts.holderOpenTitle}</dt>
                  <dd className="text-right font-medium text-rock-900">
                    <Total sums={own} converted={converted?.parts[i] ?? null} currency={currency} messages={messages} />
                  </dd>
                </div>
              ))}
            </dl>
            {mortgages.length > 0 && (
              <MortgagesLine
                sums={totals(mortgages)}
                converted={convertedMortgages?.total ?? null}
                currency={currency}
                messages={messages}
              />
            )}
            {needsRates && !converted && <p className={hint}>{home.notConverted}</p>}
            <RowLink href={localePath(locale, "/assets")}>{messages.assets.title}</RowLink>
            <RowLink href={localePath(locale, "/properties")}>{messages.properties.title}</RowLink>
            {groups.filter(({ holder }) => holder).length > 1 && (
              <RowLink href={localePath(locale, "/family-balances")}>{messages.familyBalances.title}</RowLink>
            )}
            <RowLink href={localePath(locale, "/regular")}>{messages.regular.title}</RowLink>
            <RowLink href={localePath(locale, "/retirement")}>{messages.forecast.title}</RowLink>
            <RowLink href={localePath(locale, "/company-expenses")}>{messages.companyExpenses.title}</RowLink>
          </section>
        )}
        {importedAt && <p className={hint}>{fill(home.lastImport, { date: formatDate(importedAt, messages) })}</p>}
      </div>
    </AppPage>
  );
}
