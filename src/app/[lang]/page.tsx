import { DryRunBanner } from "@/app/components/DryRunBanner";
import { Explained } from "@/app/components/Explained";
import { MortgagesLine } from "@/app/components/Mortgages";
import { RowLink } from "@/app/components/RowLink";
import { heading, hint, list } from "@/app/components/styles";
import { Total } from "@/app/components/Total";
import { Uncertain } from "@/app/components/Uncertain";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { inOneCurrency } from "@/lib/currency";
import { inGroups } from "@/lib/deadlines";
import { byHolder, totals } from "@/lib/family";
import { fill, formatDate, formatDay, getMessages, type Messages } from "@/lib/i18n";
import { swissToday } from "@/lib/properties";
import { unconfirmed } from "@/lib/questions";
import { balances } from "@/lib/spread";
import { wealthFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { deadlinesFor } from "@/server/deadlines";
import { checked, openChecks } from "@/server/checks";
import { latestRates, totalsCurrencyOf } from "@/server/currencies";
import { lastImport } from "@/server/figures";
import { currentDryRun } from "@/server/import/dry-run";
import { oneSidedTransfers } from "@/server/transfers";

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

/** The totals, without the original currencies: how much is in which one is on `/assets`. */
export default async function HomePage() {
  const locale = await pageLocale();
  const user = await requireUser();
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
  const checks = await openChecks(user.id);
  const today = swissToday();
  const { soon } = inGroups(await deadlinesFor(user.id, today), today);
  const [next] = soon;
  const isDryRun = (await currentDryRun()) !== null;
  const oneSided = (await oneSidedTransfers(user.id)).length;
  // Added up without their signs, so that a debt doesn't hide what is open.
  const open = unconfirmed(
    counted.filter(({ type }) => type !== "property"),
    (await checked(user.id)).questions,
  ).map((each) => ({ ...each, balance: each.balance?.replace("-", "") ?? null }));
  const convertedOpen = inOneCurrency([balances(open)], currency, rates);
  const importedAt = await lastImport(user.id);
  return (
    <SignedInPage user={user} messages={messages} title={fill(home.title, { name: user.name })} current="home">
      {isDryRun && <DryRunBanner messages={messages} />}
      {wealth.length === 0 && <FirstSteps messages={messages} />}
      <div className="space-y-8">
        <div className="space-y-3 empty:hidden">
          {(checks > 0 || wealth.length > 0) && (
            <RowLink href="/check">
              {checks === 0 && home.checkNone}
              {checks === 1 && home.checkOne}
              {checks > 1 && fill(home.checkMany, { count: String(checks) })}
            </RowLink>
          )}
          {next && (
            <RowLink href="/deadlines">
              {fill(soon.length === 1 ? home.oneDeadline : home.manyDeadlines, {
                count: String(soon.length),
                day: formatDay(next.day, messages),
              })}
            </RowLink>
          )}
        </div>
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
              <Total
                sums={converted ? [] : sums}
                converted={converted?.total ?? null}
                currency={currency}
                messages={messages}
              />
            </p>
            <Uncertain
              oneSided={oneSided}
              unconfirmed={new Set(open.map(({ id }) => id)).size}
              amounts={convertedOpen ? [{ currency, sum: convertedOpen.total }] : totals(open)}
              messages={messages}
            />
            <dl className={`${list} text-sm empty:hidden`}>
              {groups.map(({ holder, sums: own }, i) => (
                <div key={holder?.id ?? "open"} className="flex justify-between gap-3 px-4 py-3 text-rock-800">
                  <dt className="min-w-0 break-words">{holder?.name ?? messages.accounts.holderOpenTitle}</dt>
                  <dd className="text-right font-medium text-rock-900">
                    <Total
                      sums={converted ? [] : own}
                      converted={converted?.parts[i] ?? null}
                      currency={currency}
                      messages={messages}
                    />
                  </dd>
                </div>
              ))}
            </dl>
            {mortgages.length > 0 && (
              <MortgagesLine
                sums={convertedMortgages ? [] : totals(mortgages)}
                converted={convertedMortgages?.total ?? null}
                currency={currency}
                messages={messages}
              />
            )}
            {needsRates && !converted && <p className={hint}>{home.notConverted}</p>}
          </section>
        )}
        {importedAt && <p className={hint}>{fill(home.lastImport, { date: formatDate(importedAt, messages) })}</p>}
      </div>
    </SignedInPage>
  );
}
