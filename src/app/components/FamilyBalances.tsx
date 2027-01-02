"use client";

import Link from "next/link";
import { useState } from "react";
import { shortNames } from "@/lib/account-text";
import type { TotalCurrency } from "@/lib/currency";
import { combine, familyBalances, type Person, type PersonalFlow } from "@/lib/family-balances";
import { fill, formatAmount, formatDay, formatPeriod, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { Days } from "@/lib/import/missing";
import { Amount } from "./Amount";
import { Chips } from "./Chips";
import { Explained } from "./Explained";
import { FamilyFlowChart } from "./FamilyFlowChart";
import { heading, hint, list } from "./styles";
import { Total } from "./Total";

type Account = Parameters<typeof shortNames>[0][number] & { id: string };
/** One transfer, or a share of a payment. Its `sender` and `recipient` stay the same if people are combined. */
type Entry = PersonalFlow & {
  id: string;
  sender: string;
  recipient: string;
  text: string;
  statementId: string;
  account: Account;
} & (
    | { kind: "transfer"; toAccount: Account }
    | { kind: "paid" | "received"; what: "rent" | "cost" | "interest"; whole: string; properties: string[] }
  );
type Reason = keyof Messages["familyBalances"]["missing"];

/** Newest first. */
function yearsOf(period: Days | null): string[] {
  const [first, last] = period ? [period.firstDay, period.lastDay].map((day) => Number(day.slice(0, 4))) : [];
  return first && last ? Array.from({ length: last - first + 1 }, (_, i) => String(last - i)) : [];
}
/** The part of a period in a year, or all of it without one. */
const inYear = ({ firstDay, lastDay }: Days, year: string): Days => ({
  firstDay: firstDay.startsWith(year) ? firstDay : `${year}-01-01`,
  lastDay: lastDay.startsWith(year) ? lastDay : `${year}-12-31`,
});
/** More are shown on request. */
const AT_ONCE = 10;

/** Each leads to the statement with the payment; from a transfer's, a link leads to the other side. */
function Entries({ entries, messages }: { entries: Entry[]; messages: Messages }) {
  const texts = messages.familyBalances;
  const detailsOf = (entry: Entry) => {
    if (entry.kind === "transfer") {
      const [from = "", to = ""] = shortNames([entry.account, entry.toAccount], messages);
      return fill(texts.accounts, { from, to });
    }
    const part = fill(texts.partOf, {
      what: texts.what[entry.what],
      amount: formatAmount(entry.whole.replace("-", ""), messages),
    });
    return [part, ...entry.properties].join(" · ");
  };
  const titles = { transfer: texts.given, paid: texts.paid, received: texts.received };
  return (
    <ul className={list}>
      {entries.map((entry) => {
        const { id, kind, sender, recipient, day, currency, sum, text, statementId, account } = entry;
        return (
          <li key={id}>
            <Link
              href={localePath(messages.locale, `/accounts/${account.id}/${statementId}`)}
              prefetch={false}
              className="flex items-start justify-between gap-3 px-4 py-3 text-sm text-rock-800 hover:bg-rock-100"
            >
              <span className="min-w-0">
                <span className="block break-words text-rock-900">
                  {fill(titles[kind], { from: sender, to: recipient })}
                </span>{" "}
                <span className="block break-words text-rock-600">
                  {formatDay(day, messages)} · {text}
                </span>{" "}
                <span className="block break-words text-rock-600">{detailsOf(entry)}</span>
              </span>{" "}
              <Amount amount={sum} currency={currency} messages={messages} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * What each two people transferred to each other, as a chart and as text; if asked for, also what one paid for another or
 * received of theirs, which is only calculated. Some can be combined, to see what they gave the others.
 */
export function FamilyBalances({
  holders,
  flows,
  notCounted,
  period,
  viewer,
  currency,
  messages,
}: {
  /** The viewer first. */
  holders: Person[];
  flows: Entry[];
  /** The days of the payments that aren't in it, by the reason. */
  notCounted: { transfers: Partial<Record<Reason, string[]>>; shares: Partial<Record<Reason, string[]>> };
  /** From when to when there are statements. */
  period: Days | null;
  viewer: string;
  currency: TotalCurrency;
  messages: Messages;
}) {
  const texts = messages.familyBalances;
  const [hasShares, setHasShares] = useState(false);
  const [year, setYear] = useState("");
  const years = yearsOf(period);
  const counted = flows.filter(({ kind, day }) => (hasShares || kind === "transfer") && day.startsWith(year));
  const all = [
    ...new Map([...holders, ...counted.flatMap(({ from, to }) => [from, to])].map((each) => [each.id, each])).values(),
  ];
  const [wanted, setChosen] = useState<string[]>([]);
  // An owner without an account is only there with the shares.
  const chosen = wanted.filter((id) => all.some((person) => person.id === id));
  const seen = combine(all, counted, chosen, viewer);
  const missing = Object.entries({ ...notCounted.transfers, ...(hasShares && notCounted.shares) }).flatMap(
    ([reason, days]) => {
      const { one, many } = texts.missing[reason as Reason];
      const count = days.filter((day) => day.startsWith(year)).length;
      return count === 0 ? [] : [count === 1 ? one : fill(many, { count: String(count) })];
    },
  );
  const balances = familyBalances(seen.flows, seen.viewer);
  const given = balances.flatMap(({ people: [first, second], given: [one, other] }) => [
    { from: first.id, to: second.id, amount: one.converted },
    { from: second.id, to: first.id, amount: other.converted },
  ]);
  const arrows = given.flatMap(({ amount, ...arrow }) =>
    amount === null || amount === "0.00" ? [] : [{ ...arrow, amount }],
  );
  // Who is combined has the color of the first of them.
  const colored = seen.people.map((person) => ({
    ...person,
    color: all.findIndex(({ id }) => id === person.id || (!all.includes(person) && chosen.includes(id))),
  }));
  // Without a rate, arrows wouldn't compare. Between two people, the amounts alone say it all.
  const hasChart = all.length > 2 && arrows.length > 0 && given.every(({ amount }) => amount !== null);
  return (
    <>
      {period && (
        <div className="space-y-2">
          {years.length > 1 && (
            <Chips
              messages={messages}
              name="year"
              label={messages.payments.year}
              all={messages.payments.allYears}
              choices={years.map((each) => ({ id: each, name: each }))}
              values={[year]}
              onChoose={setYear}
            />
          )}
          <p role="status" className={hint}>
            {fill(texts.period, { period: formatPeriod(inYear(period, year), messages) })}
          </p>
        </div>
      )}
      {(flows.some(({ kind }) => kind !== "transfer") ||
        Object.values(notCounted.shares).some((days) => days.length > 0)) && (
        <div className="space-y-2">
          <Chips
            messages={messages}
            name="counted"
            label={texts.counted}
            all={texts.onlyTransfers}
            choices={[{ id: "shares", name: texts.withShares }]}
            values={[hasShares ? "shares" : ""]}
            onChoose={(id) => {
              setHasShares(id === "shares");
            }}
          />
          <p role="status" className={hint}>
            {hasShares && texts.calculated}
          </p>
        </div>
      )}
      {all.length > 2 && (
        <div className="space-y-2">
          <Chips
            messages={messages}
            isMultiple
            name="combined"
            label={texts.combine}
            all={texts.combineNobody}
            choices={all}
            values={chosen.length > 0 ? chosen : [""]}
            onChoose={(id) => {
              if (id === "") {
                setChosen([]);
              } else {
                setChosen(chosen.includes(id) ? chosen.filter((each) => each !== id) : [...chosen, id]);
              }
            }}
          />
          <p role="status" className={hint}>
            {chosen.length === 1 && texts.combineMore}
            {chosen.length > 1 && (seen.people.length === 1 ? texts.combineFewer : texts.combined)}
          </p>
        </div>
      )}
      {hasChart && (
        <FamilyFlowChart
          people={colored}
          arrows={arrows}
          hasShares={hasShares}
          currency={currency}
          messages={messages}
        />
      )}
      {balances.length === 0 && (seen.people.length > 1 || all.length < 2) && (
        <p className="text-rock-700">{texts.empty}</p>
      )}
      {balances.map(({ people: [first, second], given, more, flows: entries }) => {
        const isConverted = given.every(({ converted }) => converted !== null);
        const rows = [
          { label: fill(texts.given, { from: first.name, to: second.name }), total: given[0] },
          { label: fill(texts.given, { from: second.name, to: first.name }), total: given[1] },
          ...(more ? [{ label: fill(texts.more, { from: more.from.name, to: more.to.name }), total: more }] : []),
        ];
        const older = entries.slice(AT_ONCE);
        return (
          <section key={`${first.id} ${second.id}`} className="space-y-3">
            <h2 className={heading}>
              <Explained
                title={fill(texts.pair, { first: first.name, second: second.name })}
                closeLabel={messages.common.close}
              >
                <p>{texts.pairHint}</p>
                {hasShares && <p>{texts.sharesHint}</p>}
                {isConverted && entries.some((entry) => entry.currency !== currency) && (
                  <p>{fill(texts.converted, { currency })}</p>
                )}
              </Explained>
            </h2>
            <dl className={`${list} text-sm`}>
              {rows.map(({ label, total }) => (
                <div key={label} className="flex justify-between gap-3 px-4 py-3 text-rock-800">
                  <dt className="min-w-0 break-words">{label}</dt>
                  <dd className="shrink-0 text-right font-medium text-rock-900">
                    <Total {...total} currency={currency} messages={messages} />
                  </dd>
                </div>
              ))}
            </dl>
            {!isConverted && <p className={hint}>{messages.home.notConverted}</p>}
            {isConverted && !more && <p className={hint}>{texts.even}</p>}
            <Entries entries={entries.slice(0, AT_ONCE)} messages={messages} />
            {older.length > 0 && (
              <details className="space-y-3">
                <summary className="min-h-6 cursor-pointer text-sm text-glacier-700 hover:text-glacier-900">
                  {fill(texts.older, { count: String(older.length) })}
                </summary>
                <Entries entries={older} messages={messages} />
              </details>
            )}
          </section>
        );
      })}
      {missing.length > 0 && (
        <section className="space-y-2">
          <h2 className={heading}>{texts.missingTitle}</h2>
          <ul className={`${hint} list-disc space-y-1 pl-5`}>
            {missing.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
