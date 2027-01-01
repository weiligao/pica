/** The chart of an account's balance: a point for the end of each statement. */
import { toCents, type Cents } from "./import/amounts";
import type { Days } from "./import/missing";

export interface Point {
  id: string;
  day: string;
  balance: Cents;
  /** How far along the time shown, in percent. */
  place: number;
  /** Whether there is no statement for some days since the point before, so that no line may join them. */
  isAfterGap: boolean;
}

/** Only for drawing, in milliseconds. */
const time = (day: string) => new Date(day).getTime();

/** The points, oldest first, and where each year starts. `gaps` are the days without a statement, missing or not. */
export function balancesOf(
  statements: (Pick<Days, "lastDay"> & { id: string; closing: string })[],
  gaps: Pick<Days, "firstDay">[],
) {
  const inOrder = [...statements].sort((a, b) => a.lastDay.localeCompare(b.lastDay));
  const [first, last] = [inOrder[0]?.lastDay ?? "", inOrder.at(-1)?.lastDay ?? ""];
  const placeOf = (day: string) =>
    first === last ? 0 : ((time(day) - time(first)) / (time(last) - time(first))) * 100;
  const points = inOrder.map(({ id, lastDay, closing }, i): Point => {
    const before = inOrder[i - 1];
    return {
      id,
      day: lastDay,
      balance: toCents(closing),
      place: placeOf(lastDay),
      isAfterGap: before !== undefined && gaps.some((gap) => gap.firstDay > before.lastDay && gap.firstDay <= lastDay),
    };
  });
  const [from, to] = [Number(first.slice(0, 4)), Number(last.slice(0, 4))];
  const years = Array.from({ length: to - from }, (_, i) => {
    const year = String(from + i + 1);
    return { year, place: placeOf(`${year}-01-01`) };
  });
  return { points, years };
}

/** The points that one line joins. */
export function linked(points: Point[]): Point[][] {
  const runs: Point[][] = [];
  for (const point of points) {
    const run = runs.at(-1);
    if (run && !point.isAfterGap) {
      run.push(point);
    } else {
      runs.push([point]);
    }
  }
  return runs;
}
