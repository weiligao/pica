/** What has to be done by when, worked out from accounts, their documents and what somebody typed in. Nothing is stored. */
import { monthsLater, type Extra, type Plan, type Repayment } from "./amortization";
import { fromCents, toCents } from "./import/amounts";
import type { RateKind } from "./loans";

/** The interest of a time deposit and its last day. */
export interface DepositTerms {
  /** A year, in percent. */
  rate: string | null;
  lastDay: string;
}

/** As a statement says it. */
export interface PrintedTerms extends DepositTerms {
  statementId: string;
}

/**
 * The terms that count: what somebody typed in, until a statement shows that the deposit goes on after that. Of the
 * statements, the one that goes on longest.
 */
export function termsThatCount(
  typed: DepositTerms | null,
  printed: PrintedTerms[],
  today: string,
): (DepositTerms & { statementId: string | null }) | null {
  const [latest] = [...printed].sort((a, b) => b.lastDay.localeCompare(a.lastDay));
  if (typed && (typed.lastDay >= today || !latest || latest.lastDay <= typed.lastDay)) {
    return { ...typed, statementId: null };
  }
  return latest ?? null;
}

/** A term in a payment's text, such as "Festgeld 9 Monate". */
const TERM = /(?<![\d.,])([1-9]\d?) ?(?:(monate?n?|months?)|(?:jahre?n?|years?))(?!\p{L})/iu;

/**
 * The last day of a time deposit, worked out from the payments that opened it: one that names its number and a term. Of
 * several, the latest. Only a suggestion, for somebody to confirm.
 */
export function suggestedEnd<P extends { day: string; text: string }>(
  lastDigits: string,
  paidOut: P[],
): { lastDay: string; payment: P } | null {
  const isNamed = new RegExp(`(?<!\\d)${lastDigits}(?!\\d)`);
  const [latest] = paidOut
    .flatMap((payment) => {
      const term = lastDigits !== "" && isNamed.test(payment.text) ? TERM.exec(payment.text) : null;
      const months = Number(term?.[1]) * (term?.[2] ? 1 : 12);
      return term ? [{ lastDay: monthsLater(payment.day, months), payment }] : [];
    })
    .sort((a, b) => b.payment.day.localeCompare(a.payment.day));
  return latest ?? null;
}

/** What a document says about the rate of a loan. */
export interface PrintedRate {
  statementId: string;
  rateKind: RateKind | null;
  fixedUntil: string | null;
}

/** Until when a loan's rate is fixed. `printed`: the latest first. A plan that includes interest ends with the rate. */
export function fixedRateEnd(
  printed: PrintedRate[],
  plans: Pick<Plan, "rate" | "lastDay">[],
): { day: string; statementId: string | null } | null {
  // An earlier document still counts if later ones say nothing.
  const telling = printed.find(({ rateKind, fixedUntil }) => fixedUntil !== null || (rateKind ?? "fixed") !== "fixed");
  if (telling) {
    return telling.fixedUntil ? { day: telling.fixedUntil, statementId: telling.statementId } : null;
  }
  const last = plans
    .flatMap(({ rate, lastDay }) => (rate !== null && lastDay ? [lastDay] : []))
    .sort()
    .at(-1);
  return last ? { day: last, statementId: null } : null;
}

/** `planned`: the next payment of an amortization plan. `repayment`: a single one somebody typed in. */
export type DeadlineKind = "fixed_rate" | "time_deposit" | "repayment" | "planned" | "pillar_3a";

/** An account with its latest balance. */
export interface DeadlineAccount {
  id: string;
  type: string;
  currency: string;
  balance: string | null;
  holder: { id: string; name: string } | null;
}

export interface Deadline<A extends DeadlineAccount = DeadlineAccount> {
  kind: DeadlineKind;
  day: string;
  /** What it is about. For a Säule 3a, which can be paid into any, only the first one. */
  account: A;
  /** What says so. Null if somebody typed it in, or if it is a rule. */
  statementId: string | null;
  /** In the account's currency. */
  amount: string | null;
}

/** What is known about one account besides its balance. */
export interface Known {
  deposit: ReturnType<typeof termsThatCount>;
  fixedRate: ReturnType<typeof fixedRateEnd>;
  repayments: Repayment[];
  extras: Extra[];
}

/** How many months ahead something comes up as soon. To replace a fixed rate takes longer. */
const MONTHS_AHEAD: Record<DeadlineKind, number> = {
  fixed_rate: 12,
  time_deposit: 3,
  repayment: 3,
  planned: 3,
  pillar_3a: 3,
};

export const isZero = (balance: string | null) => balance === null || toCents(balance) === BigInt(0);

function repaymentsOf<A extends DeadlineAccount>(account: A, { repayments, extras }: Known, today: string) {
  const ahead = repayments.filter(({ day }) => day >= today);
  const isSingle = ({ day }: Repayment) => extras.some((extra) => extra.day === day);
  const planned = ahead.find((each) => !isSingle(each));
  return ahead
    .filter((each) => each === planned || isSingle(each))
    .map((each): Deadline<A> => ({
      kind: each === planned ? "planned" : "repayment",
      ...{ day: each.day, account, statementId: null, amount: fromCents(each.repaid) },
    }));
}

/** Every deadline from today on, the soonest first. `isRetired`: whether somebody can't pay into a Säule 3a anymore. */
export function deadlinesFrom<A extends DeadlineAccount>(
  accounts: A[],
  known: ReadonlyMap<string, Known>,
  today: string,
  isRetired: (personId: string) => boolean,
): Deadline<A>[] {
  const ofAccounts = accounts.flatMap((account): Deadline<A>[] => {
    const about = known.get(account.id);
    // Nothing is left of it.
    if (!about || isZero(account.balance)) {
      return [];
    }
    const { deposit, fixedRate } = about;
    return [
      ...(deposit
        ? [
            {
              kind: "time_deposit" as const,
              ...{ day: deposit.lastDay, account, statementId: deposit.statementId, amount: account.balance },
            },
          ]
        : []),
      ...(fixedRate ? [{ kind: "fixed_rate" as const, account, ...fixedRate, amount: null }] : []),
      ...repaymentsOf(account, about, today),
    ];
  });
  // Only the Swiss one has this last day; a Riester contract is in euros.
  const pillars = accounts.filter(
    ({ type, currency, holder }) => type === "pension" && currency === "CHF" && holder && !isRetired(holder.id),
  );
  const perPerson = [...Map.groupBy(pillars, ({ holder }) => holder?.id).values()].flatMap(([account]) =>
    account
      ? [
          {
            kind: "pillar_3a" as const,
            ...{ day: `${today.slice(0, 4)}-12-31`, account, statementId: null, amount: null },
          },
        ]
      : [],
  );
  return [...ofAccounts, ...perPerson].filter(({ day }) => day >= today).sort((a, b) => a.day.localeCompare(b.day));
}

/** The next planned payments apart, as they come again and again, and of the rest what comes up soon. */
export function inGroups<A extends DeadlineAccount>(deadlines: Deadline<A>[], today: string) {
  const single = deadlines.filter(({ kind }) => kind !== "planned");
  const isSoon = ({ kind, day }: Deadline<A>) => day <= monthsLater(today, MONTHS_AHEAD[kind]);
  return {
    soon: single.filter(isSoon),
    later: single.filter((each) => !isSoon(each)),
    planned: deadlines.filter(({ kind }) => kind === "planned"),
  };
}
