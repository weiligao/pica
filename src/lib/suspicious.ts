/** Payments that stand out among all others. Only hints: the limits are chosen so that few ordinary ones do. */
import type { Category } from "./categories";
import { toCents, type Cents } from "./import/amounts";
import { isWorkingDay, type Days } from "./import/missing";
import { addDays } from "./import/periods";

export const SUSPICIONS = ["twice", "high", "unknown", "overdue"] as const;
export type Suspicion = (typeof SUSPICIONS)[number];
export type Rhythm = "month" | "quarter" | "half_year" | "year";

/** What a family can change, all in whole numbers. Amounts are in the payment's own currency: francs, euros and dollars are close enough for a hint. */
export const LIMITS = {
  twice_from: { rule: "twice", usual: 50, min: 0, max: 1_000_000 },
  /** In days. An invoice and its reminder are often paid so close together. From 25 days on, every monthly payment would be one. */
  twice_within: { rule: "twice", usual: 14, min: 0, max: 24 },
  high_times: { rule: "high", usual: 2, min: 1, max: 100 },
  high_by: { rule: "high", usual: 100, min: 0, max: 1_000_000 },
  unknown_from: { rule: "unknown", usual: 500, min: 0, max: 1_000_000 },
  /** In days, later than ever before in the rhythm. */
  overdue_after: { rule: "overdue", usual: 5, min: 0, max: 60 },
} as const satisfies Record<string, { rule: Suspicion; usual: number; min: number; max: number }>;
export type LimitName = keyof typeof LIMITS;
export type Limits = Record<LimitName, number>;
export const LIMIT_NAMES = Object.keys(LIMITS) as LimitName[];
export const isLimitName = (name: string): name is LimitName => name in LIMITS;
/** The usual limits, with those that somebody changed. */
export const limitsWith = (changed: Partial<Limits> = {}): Limits => ({
  twice_from: LIMITS.twice_from.usual,
  twice_within: LIMITS.twice_within.usual,
  high_times: LIMITS.high_times.usual,
  high_by: LIMITS.high_by.usual,
  unknown_from: LIMITS.unknown_from.usual,
  overdue_after: LIMITS.overdue_after.usual,
  ...changed,
});

interface Paid {
  id: string;
  accountId: string;
  currency: string;
  day: string;
  /** Negative for money that left the account. */
  amount: string;
  text: string;
  payee: string | null;
  category: Category | null;
}

export type Reason<Payment> =
  /** The same was paid a few days before. */
  | { kind: "twice"; earlier: Payment }
  /** With the most that was paid to this payee in the year before, as a negative amount. */
  | { kind: "high"; most: string }
  | { kind: "unknown" }
  /** The payment is the last one that came. */
  | { kind: "overdue"; every: Rhythm };

export interface Suspicious<Payment> {
  payment: Payment;
  reasons: Reason<Payment>[];
}

const YEAR = 365;
/** How long a payment is pointed out, in days before the newest one. Money paid twice can be asked back for long. */
const SHOWN_FOR = { twice: YEAR, others: 90 };
/** So often before, and it is a habit, such as a weekly class. */
const HABIT = 2;
/** With fewer payments to a payee in a year, nothing is usual yet. */
const USUAL_FROM = 3;
/** An account's first months are full of payees that are only new to Pica. */
const KNOWN_AFTER = 180;
/** Days from one payment to the next, and how many payments show the rhythm. Weekends and holidays move them a little. */
export const RHYTHMS: { every: Rhythm; min: number; max: number; count: number }[] = [
  { every: "month", min: 25, max: 36, count: 4 },
  { every: "quarter", min: 82, max: 101, count: 3 },
  { every: "half_year", min: 172, max: 195, count: 3 },
  { every: "year", min: 350, max: 380, count: 3 },
];

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
const isOut = ({ amount }: Paid) => amount.startsWith("-");
const size = ({ amount }: Paid): Cents => toCents(amount.replace("-", ""));
const payeeOf = ({ payee, currency }: Paid) => payee && `${currency} ${payee.toLowerCase()}`;
const inCents = (limit: number): Cents => BigInt(limit) * BigInt(100);
const ordinary = <Payment>(): Reason<Payment>[] => [];

/** `same` are the earlier payments of the same amount to the same payee. */
function twice<Payment extends Paid>(payment: Payment, same: Payment[], limits: Limits): Reason<Payment>[] {
  const earlier = same.at(-1);
  const isSoon = (first: Payment, later: Payment) => daysBetween(first.day, later.day) <= limits.twice_within;
  const habits = same.slice(1).filter((each, i) => isSoon(same[i] ?? each, each)).length;
  return earlier &&
    isSoon(earlier, payment) &&
    habits < HABIT &&
    size(payment) >= inCents(limits.twice_from) &&
    payment.category !== "cash"
    ? [{ kind: "twice", earlier }]
    : ordinary();
}

/** `before` is what was paid to the same payee. */
function high<Payment extends Paid>(payment: Payment, before: Payment[], limits: Limits): Reason<Payment>[] {
  const usual = before.filter(({ day }) => day >= addDays(payment.day, -YEAR));
  const [first] = usual;
  if (!first || usual.length < USUAL_FROM) {
    return ordinary();
  }
  const most = usual.reduce((a, b) => (size(b) > size(a) ? b : a), first);
  const isHigh =
    size(payment) > size(most) * BigInt(limits.high_times) && size(payment) >= size(most) + inCents(limits.high_by);
  return isHigh ? [{ kind: "high", most: most.amount }] : ordinary();
}

/** What stands out about the payments that left an account, each compared with those before it. */
function paidOut<Payment extends Paid>(inOrder: Payment[], newest: string, limits: Limits): Suspicious<Payment>[] {
  const sameBefore = new Map<string, Payment[]>();
  const paidBefore = new Map<string, Payment[]>();
  /** Also who sent money, or was paid in another currency. */
  const known = new Set<string>();
  const accountSince = new Map<string, string>();
  return inOrder.map((payment) => {
    const payee = payeeOf(payment);
    const name = payment.payee?.toLowerCase();
    const what = `${payee ?? `${payment.currency} ${payment.text}`} ${payment.amount}`;
    const same = sameBefore.get(what) ?? [];
    const before = paidBefore.get(payee ?? "") ?? [];
    const since = accountSince.get(payment.accountId) ?? payment.day;
    const reasons = ordinary<Payment>();
    if (isOut(payment) && payment.day >= addDays(newest, -SHOWN_FOR.twice)) {
      reasons.push(...twice(payment, same, limits));
    }
    if (isOut(payment) && payment.day >= addDays(newest, -SHOWN_FOR.others)) {
      reasons.push(...high(payment, before, limits));
      const isNew =
        name !== undefined &&
        !known.has(name) &&
        size(payment) >= inCents(limits.unknown_from) &&
        payment.category !== "cash" &&
        since <= addDays(payment.day, -KNOWN_AFTER);
      reasons.push(...(isNew ? [{ kind: "unknown" } as const] : []));
    }
    sameBefore.set(what, [...same, payment]);
    if (payee && isOut(payment)) {
      paidBefore.set(payee, [...before, payment]);
    }
    if (name !== undefined) {
      known.add(name);
    }
    accountSince.set(payment.accountId, since);
    return { payment, reasons };
  });
}

/** The last payment of each rhythm that stopped, if the account's statements go on for long enough to show it. */
function overdue<Payment extends Paid>(
  inOrder: Payment[],
  statements: (Days & { accountId: string })[],
  newest: string,
  limits: Limits,
): Suspicious<Payment>[] {
  const withPayee = inOrder.filter(({ payee }) => payee !== null);
  const groups = Map.groupBy(withPayee, (payment) => `${payeeOf(payment)} ${isOut(payment)}`);
  return [...groups.values()].flatMap((group) => {
    const payment = group.at(-1);
    const rhythm = RHYTHMS.find(({ min, max, count }) => {
      const latest = group.slice(-count);
      const gaps = latest.slice(1).map(({ day }, i) => daysBetween(latest[i]?.day ?? day, day));
      return latest.length === count && gaps.every((gap) => gap >= min && gap <= max);
    });
    if (!payment || !rhythm) {
      return [];
    }
    const due = addDays(payment.day, rhythm.max + limits.overdue_after);
    if (due < addDays(newest, -SHOWN_FOR.others)) {
      return [];
    }
    const own = statements.filter(({ accountId }) => accountId === payment.accountId);
    for (let day = payment.day; day <= due; day = addDays(day, 1)) {
      if (isWorkingDay(day) && !own.some(({ firstDay, lastDay }) => firstDay <= day && day <= lastDay)) {
        return [];
      }
    }
    return [{ payment, reasons: [{ kind: "overdue", every: rhythm.every }] }];
  });
}

/**
 * What stands out, the newest first. `payments` are all there are, without transfers, as somebody new is only known by
 * the others. `isAnswered` says whether somebody already looked at a payment for a reason.
 */
export function suspicious<Payment extends Paid>(
  payments: Payment[],
  statements: (Days & { accountId: string })[],
  isAnswered: (paymentId: string, kind: Suspicion) => boolean,
  limits: Limits,
): Suspicious<Payment>[] {
  const inOrder = payments.toSorted((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
  // Not today, or what was imported late would never be pointed out.
  const newest = inOrder.at(-1)?.day ?? "";
  return [...overdue(inOrder, statements, newest, limits), ...paidOut(inOrder, newest, limits)]
    .map(({ payment, reasons }) => ({
      payment,
      reasons: reasons.filter(({ kind }) => !isAnswered(payment.id, kind)),
    }))
    .filter(({ reasons }) => reasons.length > 0)
    .sort((a, b) => b.payment.day.localeCompare(a.payment.day));
}
