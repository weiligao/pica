/** Questions about a balance that other statements have answered since. */
import type { FlagKind, StatementKind } from "./document";
import type { Days } from "./missing";
import { addDays, continues } from "./periods";

export interface Neighbor extends Days {
  kind: StatementKind;
  opening: string | null;
  closing: string;
  /** Whether it is itself in question, so that it proves nothing. */
  isDoubted: boolean;
}

/**
 * Whether the account's other statements prove the balance that is asked about. After a gap, the next one has to start
 * with it, or the one in between has come. If the statement itself didn't show everything, those on both sides have to
 * fit: then its payments are right, too. Without payments, some may not have been read, which no balance shows.
 */
export function isSettled(
  kind: FlagKind,
  asked: Omit<Neighbor, "isDoubted"> & { hasPayments: boolean },
  others: Neighbor[],
): boolean {
  const { opening } = asked;
  if (asked.kind !== "movements" || opening === null || (kind !== "gap_before" && kind !== "unproven")) {
    return false;
  }
  const solid = others.flatMap((other) =>
    other.opening !== null && !other.isDoubted ? [{ ...other, opening: other.opening }] : [],
  );
  const isBefore = solid.some((other) => other.lastDay < asked.lastDay && continues(other, { ...asked, opening }));
  const isAfter = solid.some((other) => other.lastDay > asked.lastDay && continues(asked, other));
  return kind === "gap_before" ? isBefore || isAfter : asked.hasPayments && isBefore && isAfter;
}

/** Whether the statement right before this one is among the missing that are listed: then it is asked for only there. */
export const isListedAsMissing = ({ firstDay }: Pick<Days, "firstDay">, missing: (Days & { isOld: boolean })[]) =>
  missing.some(({ lastDay, isOld }) => !isOld && addDays(lastDay, 1) === firstDay);
