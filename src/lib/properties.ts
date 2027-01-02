import { fromCents, toCents, type Cents } from "./import/amounts";
import type { Share } from "./loans";

// Keys, never shown: the names are in `src/lib/i18n/`.
/** `garage` is one space in an underground garage, rented out by itself or together with a flat. */
export const PROPERTY_KINDS = ["flat", "garage"] as const;
export type PropertyKind = (typeof PROPERTY_KINDS)[number];

/** What people can always change about a property. */
export interface PropertyDetails {
  name: string;
  kind: PropertyKind;
  country: PropertyCountry;
  address: string | null;
}

/** Where it is, as the rules for rents differ. */
export const PROPERTY_COUNTRIES = ["CH", "DE", "other"] as const;
export type PropertyCountry = (typeof PROPERTY_COUNTRIES)[number];

export const MAX_ADDRESS_LENGTH = 200;

/** Where a value is from. */
export const VALUE_SOURCES = ["estimate", "bank", "appraisal", "purchase"] as const;
export type ValueSource = (typeof VALUE_SOURCES)[number];

/** Long before any figure somebody still needs. */
export const FIRST_YEAR = 1950;

/** What the manager's yearly statement and the tax office's letters say about a property. At least one amount is there. */
export interface YearFigures {
  year: number;
  additionalCosts: string | null;
  fundPaid: string | null;
  fundBalance: string | null;
  taxValue: string | null;
  rentalValue: string | null;
}

/** Who owns or owes a part. Without an ID while that is open. */
export interface Owner {
  id: string | null;
  name: string | null;
  /** Whether their part counts in the family's totals. */
  isFamily: boolean;
}

/** An owner as somebody chose them: who signs in, a co-owner Pica knows, somebody new, or null while it is open. */
export type ChosenOwner = { user: string } | { coOwner: string } | { name: string; isFamily: boolean } | null;

export const MAX_OWNERS = 20;

export type OwnedShare = Share & { owner: Owner };

/** What counts on a day: the latest up to then, whatever the order. */
export function latestUpTo<Row>(rows: Row[], day: string, dayOf: (row: Row) => string): Row | null {
  return rows
    .filter((row) => dayOf(row) <= day)
    .reduce<Row | null>((latest, row) => (latest && dayOf(latest) >= dayOf(row) ? latest : row), null);
}

const ZERO = BigInt(0);

/** All shares up to each one, as a fraction. */
function running(shares: Share[]): { above: bigint; below: bigint }[] {
  let [above, below] = [ZERO, BigInt(1)];
  return shares.map(({ numerator, denominator }) => {
    above = above * BigInt(denominator) + BigInt(numerator) * below;
    below *= BigInt(denominator);
    return { above, below };
  });
}

/** Whether the shares are one together. */
function isWhole(shares: Share[]): boolean {
  const all = running(shares).at(-1);
  return all !== undefined && all.above === all.below;
}

/** Why chosen shares can't be saved: they aren't one together, or name somebody twice. Null if they can. */
export function problemWith(shares: (Share & { owner: ChosenOwner })[]): "sum" | "twice" | null {
  const owners = shares.map(({ owner }) => JSON.stringify(owner));
  if (new Set(owners).size < owners.length) {
    return "twice";
  }
  return isWhole(shares) ? null : "sum";
}

/** An amount divided by shares that are one together. The parts add up to it, to the cent. */
export function split<S extends Share>(amount: string, shares: S[]): (S & { amount: string })[] {
  const cents = toCents(amount);
  const size = cents < ZERO ? -cents : cents;
  const upTo = running(shares).map(({ above, below }) => (size * above) / below);
  return shares.map((share, i) => {
    const part: Cents = (upTo[i] ?? ZERO) - (upTo[i - 1] ?? ZERO);
    return { ...share, amount: fromCents(cents < ZERO ? -part : part) };
  });
}

/** A debt divided among the properties it is for: by what each is worth, as no document says. */
export function dividedByValue<P extends { value: string }>(debt: string, worth: P[]): (P & { amount: string })[] {
  const all = Number(worth.reduce((sum, { value }) => sum + toCents(value), ZERO));
  return split(
    debt,
    worth.map((each) => ({ ...each, numerator: Number(toCents(each.value)), denominator: all })),
  );
}

/** Far more than any land register needs, and still a whole number for Postgres. */
const MAX_PART = 1_000_000;
const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b));

/** A share somebody typed, such as "1/3", "50 %" or "33.5". Null if it is none. */
export function parseShare(typed: string): Share | null {
  const fraction = /^\s*(\d{1,7})\s*\/\s*(\d{1,7})\s*$/.exec(typed);
  const percent = /^\s*(\d{1,3})(?:[.,](\d{1,4}))?\s*%?\s*$/.exec(typed);
  const [, above = "", below = ""] = fraction ?? percent ?? [];
  const [numerator, denominator] = fraction
    ? [Number(above), Number(below)]
    : [Number(above + below), 100 * 10 ** below.length];
  if (!numerator || numerator > denominator) {
    return null;
  }
  const by = divisor(numerator, denominator);
  const share = { numerator: numerator / by, denominator: denominator / by };
  return share.denominator <= MAX_PART ? share : null;
}

/** An amount somebody typed, such as "1'250'000" or "1.250.000,50", in the form amounts have. Null if it is none. */
export function parseAmount(typed: string): string | null {
  const plain = typed.trim();
  const grouped = /^(\d{1,3}(?:([.,'’\s])\d{3})(?:\2\d{3})*)(?:([.,])(\d{1,2}))?$/.exec(plain);
  const simple = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(plain);
  // "1,250.5", but not "1.250.5".
  const [whole, decimals = ""] =
    grouped && grouped[2] !== grouped[3] ? [grouped[1], grouped[4]] : [simple?.[1], simple?.[2]];
  const digits = (whole ?? "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits !== "" && digits.length <= 12 ? `${digits}.${decimals.padEnd(2, "0")}` : null;
}

/**
 * Whose debt a loan is: as its latest document says, if it prints everybody's share and somebody has said who they all
 * are; otherwise it is divided like the property.
 */
export function sharesOfDebt(
  borrowers: { name: string; numerator: number | null; denominator: number | null; person: Owner | null }[],
  ownership: OwnedShare[],
): OwnedShare[] {
  const known = borrowers.flatMap(({ numerator, denominator, person }) =>
    numerator && denominator && person ? [{ numerator, denominator, owner: person }] : [],
  );
  return known.length > 0 && known.length === borrowers.length ? known : ownership;
}

/** What each person has of a property: their part of its value, and of its debts. By the order they come in. */
export function byOwner(value: OwnedPart[], debts: OwnedPart[]) {
  const all = [...value.map((part) => ({ part, isDebt: false })), ...debts.map((part) => ({ part, isDebt: true }))];
  return [...Map.groupBy(all, ({ part }) => part.owner.id ?? "").values()].flatMap((group) => {
    const [first] = group;
    const of = (isDebt: boolean) => group.filter((each) => each.isDebt === isDebt).map(({ part }) => part);
    return first ? [{ owner: first.part.owner, value: of(false), debts: of(true) }] : [];
  });
}
type OwnedPart = { owner: Owner; currency: string; amount: string };

/** Today in Switzerland, as the database has days. */
export const swissToday = (now = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(now);

/**
 * Something of a loan, such as its debt or interest, by whose it is on a day: as its document prints, otherwise by the
 * worth of its properties and who owns them. Empty if it can't be told.
 */
export function partsOfLoan(
  amount: string,
  day: string,
  borrowers: Parameters<typeof sharesOfDebt>[0],
  its: { values: { day: string; value: string }[]; shares: { firstDay: string; shares: OwnedShare[] }[] }[],
): { amount: string; shares: OwnedShare[] }[] {
  const printed = sharesOfDebt(borrowers, []);
  if (printed.length > 0) {
    return [{ amount, shares: printed }];
  }
  const worth = its.flatMap(({ values, shares }) => {
    const value = latestUpTo(values, day, (each) => each.day)?.value;
    return value ? [{ value, shares }] : [];
  });
  const [only] = its.length === 1 ? its : [];
  const divided = only ? [{ amount, shares: only.shares }] : dividedByValue(amount, worth);
  return divided.map((each) => ({
    amount: each.amount,
    shares: latestUpTo(each.shares, day, ({ firstDay }) => firstDay)?.shares ?? [],
  }));
}

/** For lists only: where cents are divided, the order must not depend on a name, which people change. */
export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "de");
