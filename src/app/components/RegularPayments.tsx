import Link from "next/link";
import { accountDigits, accountName } from "@/lib/account-text";
import type { AccountDetails } from "@/lib/accounts";
import type { Category } from "@/lib/categories";
import { inOneCurrency, type Rates, type TotalCurrency } from "@/lib/currency";
import { totals } from "@/lib/family";
import { fill, formatAmount, formatDay, formatMonth, formatPeriod, type Messages } from "@/lib/i18n";
import { paymentPath } from "@/lib/payment-link";
import { toCents } from "@/lib/import/amounts";
import type { Days } from "@/lib/import/missing";
import type { Regular } from "@/lib/regular";
import { Explained } from "./Explained";
import { heading, hint, list, textLink } from "./styles";
import { Total } from "./Total";

type Found = Regular<{
  id: string;
  day: string;
  payee: string | null;
  text: string;
  category: Category | null;
  currency: string;
  accountId: string;
  statementId: string;
}> & { holder: { name: string } | null };

interface LoanLeftOut extends Days {
  account: Pick<AccountDetails, "name" | "type"> & { id: string; lastDigits: string };
  currency: string;
  interest: string;
}

const sumOf = ({ payment, perMonth }: Found) => ({ currency: payment.currency, sum: perMonth });
const size = (amount: string) => toCents(amount.replace("-", ""));

/** What comes in and goes out regularly, per month: everybody's, or one person's. */
export function RegularPayments({
  found,
  loans,
  hasNames,
  currency,
  rates,
  messages: m,
}: {
  found: Found[];
  /** Those whose interest isn't in it. */
  loans: LoanLeftOut[];
  /** Whether each says whose it is. */
  hasNames: boolean;
  currency: TotalCurrency;
  rates: Rates | null;
  messages: Messages;
}) {
  const { regular: texts } = m;
  const converted = inOneCurrency(
    found.map((each) => [sumOf(each)]),
    currency,
    rates,
  );
  const rows = found
    .map((each, i) => ({ ...each, converted: converted?.parts[i] ?? null }))
    .sort((a, b) => Number(size(b.converted ?? b.perMonth) - size(a.converted ?? a.perMonth)));
  const income = rows.filter(({ perMonth }) => !perMonth.startsWith("-"));
  const costs = rows.filter(({ perMonth }) => perMonth.startsWith("-"));
  const needsRates = rows.some(({ payment }) => payment.currency !== currency);
  const sumUp = (some: Found[]) => ({
    sums: totals(some.map(({ payment, perMonth }) => ({ currency: payment.currency, balance: perMonth }))),
    converted:
      converted &&
      (inOneCurrency(
        some.map((each) => [sumOf(each)]),
        currency,
        rates,
      )?.total ??
        null),
  });
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className={heading}>
          <Explained title={texts.perMonth} closeLabel={m.common.close}>
            <p>{texts.how}</p>
            <p>{texts.amountHint}</p>
            <p>{texts.leftOut}</p>
            {needsRates && converted && rates && (
              <p>{fill(m.home.converted, { currency, date: formatDay(rates.day, m) })}</p>
            )}
          </Explained>
        </h2>
        <dl className={list}>
          {(
            [
              [texts.income, income],
              [texts.costs, costs],
              [texts.left, rows],
            ] as const
          ).map(([name, some]) => (
            <div key={name} className="flex justify-between gap-3 px-4 py-3 text-rock-900 last:font-bold">
              <dt className="min-w-0">{name}</dt>
              <dd className="shrink-0 text-right">
                {some.length === 0 ? "–" : <Total {...sumUp(some)} currency={currency} messages={m} />}
              </dd>
            </div>
          ))}
        </dl>
        {needsRates && !converted && <p className={hint}>{m.home.notConverted}</p>}
        {loans.length > 0 && (
          <div className="space-y-1 text-sm break-words text-rock-800">
            <p>{texts.loansLeftOut}</p>
            <ul className="list-disc space-y-1 pl-5">
              {loans.map(({ account, currency: own, interest, firstDay, lastDay }) => (
                <li key={account.id}>
                  <Link href={`/accounts/${account.id}`} prefetch={false} className={textLink}>
                    {`${accountName(account, m)} ${accountDigits(account)}`.trim()}
                  </Link>
                  {`: ${own} ${formatAmount(interest, m)}, ${formatPeriod({ firstDay, lastDay }, m)}`}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      {(
        [
          [texts.income, income, texts.noIncome],
          [texts.costs, costs, texts.noCosts],
        ] as const
      ).map(([title, some, none]) => (
        <section key={title} className="space-y-3">
          <h2 className={heading}>{title}</h2>
          {some.length === 0 ? (
            <p className={hint}>{none}</p>
          ) : (
            <ul className={list}>
              {some.map((each) => (
                <li key={each.payment.id}>
                  <Row each={each} hasName={hasNames} currency={currency} messages={m} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

/** Leads to the statement with the latest payment, where its category can be changed. */
function Row({
  each,
  hasName,
  currency,
  messages: m,
}: {
  each: Found & { converted: string | null };
  hasName: boolean;
  currency: TotalCurrency;
  messages: Messages;
}) {
  const { regular: texts } = m;
  const { payment, every, amount, since, isMaybeOlder, converted, holder } = each;
  const about = [
    payment.category ? m.categories[payment.category] : m.categoryForm.open,
    ...(hasName ? [holder?.name ?? m.accounts.holderOpenTitle] : []),
  ];
  const often = fill(texts.every[every], { amount: `${payment.currency} ${formatAmount(amount, m)}` });
  const from = fill(isMaybeOlder ? texts.atLeastSince : texts.since, { month: formatMonth(since.slice(0, 7), m) });
  return (
    <Link
      href={paymentPath(payment.accountId, payment.statementId, payment.id)}
      prefetch={false}
      className="flex items-start justify-between gap-3 px-4 py-3 text-sm text-rock-800 hover:bg-rock-100"
    >
      <span className="min-w-0 break-words">
        <span className="block font-medium text-rock-900">{payment.payee ?? payment.text}</span>{" "}
        <span className="block text-rock-600">{about.join(" · ")}</span>{" "}
        <span className="block text-rock-600">
          {often}, {from}
        </span>{" "}
        <span className="block text-rock-600">{fill(texts.latest, { day: formatDay(payment.day, m) })}</span>
      </span>{" "}
      <span className="shrink-0 text-right text-rock-900">
        <Total sums={[sumOf(each)]} converted={converted} currency={currency} messages={m} />
      </span>
    </Link>
  );
}
