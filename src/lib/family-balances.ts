import type { Sum } from "./currency";
import { totals } from "./family";
import { fromCents, toCents, type Cents } from "./import/amounts";
import { split, type OwnedShare } from "./properties";

export interface Person {
  id: string;
  name: string;
}

/**
 * Money that one person gave another: a transfer, what they paid for the other, or their share of what the other
 * received, such as a rent.
 */
export interface PersonalFlow extends Sum {
  from: Person;
  to: Person;
  day: string;
  /** From `inCurrency`: null if a rate is missing. */
  cents: Cents | null;
}

/** An amount in one currency, or null if a rate is missing, with the original sums. */
interface Total {
  converted: string | null;
  sums: Sum[];
}

export interface Balance<Flow extends PersonalFlow> {
  /** The viewer first, if it is about them. */
  people: [Person, Person];
  /** What the first gave the second, and the other way round. */
  given: [Total, Total];
  /** What one gave more than the other. Null if both gave the same, or if a rate is missing. */
  more: (Total & { from: Person; to: Person }) | null;
  /** Newest first. */
  flows: Flow[];
}

const add = (cents: Cents[]) => cents.reduce((sum, each) => sum + each, BigInt(0));
const negative = (sum: string) => fromCents(-toCents(sum));

/** What one person paid for another, or received of theirs. */
interface Share {
  kind: "paid" | "received";
  from: Person;
  to: Person;
  sum: string;
}

/**
 * What a payment on somebody's account means between them and the other owners in the family: they paid the others'
 * shares, or received them. `parts` is what of it belongs to which owners. Whose share is open isn't in it.
 */
export function forOthers(parts: { amount: string; shares: OwnedShare[] }[], holder: Person): Share[] {
  const shares = parts
    .flatMap(({ amount, shares }) => split(amount, shares))
    .flatMap(({ amount, owner: { id, name, isFamily } }) =>
      isFamily && id !== null && name !== null && id !== holder.id ? [{ owner: { id, name }, amount }] : [],
    );
  return [...Map.groupBy(shares, ({ owner }) => owner.id).values()].flatMap((ofOwner): Share[] => {
    const [first] = ofOwner;
    const cents = add(ofOwner.map(({ amount }) => toCents(amount)));
    if (!first || cents === BigInt(0)) {
      return [];
    }
    return cents < BigInt(0)
      ? [{ kind: "paid", from: holder, to: first.owner, sum: fromCents(-cents) }]
      : [{ kind: "received", from: first.owner, to: holder, sum: fromCents(cents) }];
  });
}

const COMBINED = "combined";

/**
 * Some people seen as one, in the place of the first of them: what they gave each other is left out. One alone stays as
 * they are. `viewer` is who the viewer is then.
 */
export function combine<Flow extends PersonalFlow>(people: Person[], flows: Flow[], chosen: string[], viewer: string) {
  const members = people.filter(({ id }) => chosen.includes(id));
  const [first] = members;
  if (!first || members.length < 2) {
    return { people, flows, viewer };
  }
  const together: Person = { id: COMBINED, name: members.map(({ name }) => name).join(" + ") };
  const seen = (person: Person) => (chosen.includes(person.id) ? together : person);
  return {
    people: people.filter((person) => person === first || !chosen.includes(person.id)).map(seen),
    flows: flows
      .map((flow) => ({ ...flow, from: seen(flow.from), to: seen(flow.to) }))
      .filter(({ from, to }) => from.id !== to.id),
    viewer: chosen.includes(viewer) ? COMBINED : viewer,
  };
}

/** What each two people gave each other, the viewer's own first. */
export function familyBalances<Flow extends PersonalFlow>(flows: Flow[], viewer: string): Balance<Flow>[] {
  const rank = ({ id }: Person) => (id === viewer ? 0 : 1);
  const inOrder = (a: Person, b: Person) =>
    rank(a) - rank(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  const pairs = Map.groupBy(flows, ({ from, to }) => [from.id, to.id].sort().join(" "));
  const balances = [...pairs.values()].flatMap((ofPair) => {
    const [some] = ofPair;
    if (!some) {
      return [];
    }
    const [first, second] = inOrder(some.from, some.to) < 0 ? [some.from, some.to] : [some.to, some.from];
    const total = (
      signed: { currency: string; sum: string; cents: Cents | null }[],
    ): Total & { cents: Cents | null } => {
      const known = signed.map(({ cents }) => cents).filter((cents) => cents !== null);
      const cents = known.length < signed.length ? null : add(known);
      return {
        cents,
        converted: cents === null ? null : fromCents(cents),
        sums: totals(signed.map((each) => ({ currency: each.currency, balance: each.sum }))).sort((a, b) =>
          a.currency.localeCompare(b.currency),
        ),
      };
    };
    const givenBy = (person: Person) => {
      const { cents: _, ...given } = total(ofPair.filter(({ from }) => from.id === person.id));
      return given;
    };
    /** As seen by one person: what they gave, less what they got. */
    const netOf = (person: Person) =>
      total(
        ofPair.map((flow) =>
          flow.from.id === person.id
            ? flow
            : { ...flow, sum: negative(flow.sum), cents: flow.cents === null ? null : -flow.cents },
        ),
      );
    const { cents } = netOf(first);
    const [from, to] = cents !== null && cents < BigInt(0) ? [second, first] : [first, second];
    const { cents: _, ...net } = netOf(from);
    return [
      {
        people: [first, second] satisfies [Person, Person],
        given: [givenBy(first), givenBy(second)] satisfies [Total, Total],
        more: cents === null || cents === BigInt(0) ? null : { ...net, from, to },
        flows: ofPair.toSorted((a, b) => b.day.localeCompare(a.day)),
      },
    ];
  });
  return balances.sort((a, b) => inOrder(a.people[0], b.people[0]) || inOrder(a.people[1], b.people[1]));
}
