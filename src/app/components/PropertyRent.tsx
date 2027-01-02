import Link from "next/link";
import { accountDigits, accountName } from "@/lib/account-text";
import { fill, formatAmount, formatDay, formatPeriod, type Messages } from "@/lib/i18n";
import { paymentPath } from "@/lib/payment-link";
import type { RentLeft } from "@/lib/rent";
import { Amount } from "./Amount";
import { Disclosure } from "./Disclosure";
import { Explained } from "./Explained";
import { heading, hint, list } from "./styles";
import { UnassignedPayments } from "./UnassignedPayments";

type Gap = RentLeft["accountsWithout"][number];

/** A property's rent over twelve months, what it cost, what is left, and what Pica doesn't know about it. */
export function PropertyRent({
  propertyId,
  currency,
  rent,
  unassigned,
  messages: m,
}: {
  propertyId: string;
  currency: string;
  rent: RentLeft | null;
  unassigned: Parameters<typeof UnassignedPayments>[0]["payments"];
  messages: Messages;
}) {
  const texts = m.propertyPayments;
  const named = (account: Gap["account"]) => `${accountName(account, m)} ${accountDigits(account)}`.trim();
  const gap = (text: string, { account, without }: Gap) =>
    fill(text, { account: named(account), days: without.map((days) => formatPeriod(days, m)).join("; ") });
  const unclear = rent?.payments.filter(({ part }) => part === "unclear").length ?? 0;
  const warnings = rent
    ? [
        ...rent.accountsWithout.map((each) => gap(texts.statementsMissing, each)),
        ...rent.accountsNoted.map((each) => gap(texts.statementsNoted, each)),
        ...rent.mortgagesWithout.map((each) => gap(texts.interestMissing, each)),
        ...rent.mortgagesUnknown.map((account) => fill(texts.interestUnknown, { account: named(account) })),
        ...(unclear > 0 ? [fill(texts.unclear, { count: String(unclear) })] : []),
      ]
    : [];
  const figures = rent?.figures;
  const rows = figures
    ? [
        [texts.rent, figures.rent] as const,
        [texts.costs, figures.costs] as const,
        ...(figures.interest === null ? [] : [[texts.interest, figures.interest] as const]),
        [texts.left, figures.left] as const,
      ]
    : [];
  return (
    <section className="space-y-3">
      <h3 className={heading}>
        <Explained title={texts.title} closeLabel={m.common.close}>
          <p>{texts.hint}</p>
          <p>{texts.hintInterest}</p>
          <p>{texts.hintAssign}</p>
        </Explained>
      </h3>
      {rent ? (
        <>
          <p className={hint}>{formatPeriod(rent.year, m)}</p>
          {figures ? (
            <dl className={list}>
              {rows.map(([term, amount]) => (
                <div key={term} className="flex justify-between gap-3 px-4 py-3 text-rock-900 last:font-bold">
                  <dt className="min-w-0">{term}</dt>
                  <dd className="shrink-0 text-right">
                    <Amount amount={amount} currency={currency} messages={m} />
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-rock-700">{m.home.notConverted}</p>
          )}
          {warnings.length > 0 && (
            <ul className="space-y-1 text-sm break-words text-rock-800">
              {warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
          {rent.payments.length > 0 && (
            <Disclosure title={fill(texts.counted, { count: String(rent.payments.length) })}>
              <ul className={list}>
                {rent.payments.map(
                  ({ id, day, amount, whole, text, category, part, currency: own, accountId, statementId }) => (
                    <li key={id}>
                      <Link
                        href={paymentPath(accountId, statementId, id)}
                        prefetch={false}
                        className="flex items-start justify-between gap-3 px-4 py-3 text-sm text-rock-600 hover:bg-rock-100"
                      >
                        <span className="min-w-0">
                          <span className="block break-words text-rock-900">{text}</span>{" "}
                          <span className="block">
                            {formatDay(day, m)} · {category ? m.categories[category] : m.categoryForm.open}
                            {part === "unclear" && ` · ${texts.notCounted}`}
                            {whole !== amount && ` · ${fill(texts.partOf, { amount: formatAmount(whole, m) })}`}
                          </span>
                        </span>{" "}
                        <span className="shrink-0 text-rock-900">
                          <Amount amount={amount} currency={own} messages={m} />
                        </span>
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            </Disclosure>
          )}
        </>
      ) : (
        <p className={hint}>{texts.empty}</p>
      )}
      <UnassignedPayments propertyId={propertyId} payments={unassigned} isOpen={!rent} messages={m} />
    </section>
  );
}
