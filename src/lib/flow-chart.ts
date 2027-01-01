/** Where people and arrows go in a chart of the money between them. Only for drawing, so plain numbers will do. */
import { toCents } from "./import/amounts";
import { shareOf } from "./months";

interface Point {
  x: number;
  y: number;
}

export interface Arrow {
  from: string;
  to: string;
  /** Converted, so that arrows compare. */
  amount: string;
}

export const WIDTH = 360;
/** Of a person's circle. */
export const RADIUS = 24;
const RING = 125;
/** Above and below the circles, for the names. */
const MARGIN = RADIUS + 32;
/** Thinner with more people, as their arrows cross. */
const maxThickness = (people: number) => (people > 3 ? 8 : 14);
const GAP = 5;

/** Everybody on a ring, the first at the top and the others clockwise. Two are side by side. */
function placed(people: string[]): { places: Map<string, Point>; height: number } {
  const first = people.length === 2 ? Math.PI : -Math.PI / 2;
  const points = people.map((_, i) => {
    const angle = first + (2 * Math.PI * i) / people.length;
    return { x: WIDTH / 2 + RING * Math.cos(angle), y: RING * Math.sin(angle) };
  });
  const ys = points.map(({ y }) => y);
  const top = Math.min(...ys) - MARGIN;
  return {
    places: new Map(people.map((id, i) => [id, { x: points[i]?.x ?? 0, y: (points[i]?.y ?? 0) - top }])),
    height: Math.max(...ys) + MARGIN - top,
  };
}

/**
 * A straight arrow from person to person for each amount, as thick as it is large. Two in opposite directions are side by
 * side, each on the right of its way, with its amount on its outer side.
 */
export function flowChart(people: string[], arrows: Arrow[]) {
  const { places, height } = placed(people);
  const cents = arrows.map(({ amount }) => toCents(amount));
  const largest = cents.reduce((max, each) => (each > max ? each : max), BigInt(0));
  return {
    height,
    places,
    arrows: arrows.flatMap((arrow, i) => {
      const [from, to] = [places.get(arrow.from), places.get(arrow.to)];
      if (!from || !to) {
        return [];
      }
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
      const right = { x: -along.y, y: along.x };
      const half = Math.max(1.5, (maxThickness(people.length) * shareOf(cents[i] ?? BigInt(0), largest)) / 100) / 2;
      const head = { half: half + 4, length: half + 8 };
      const aside = head.half + 1.5;
      const at = (way: number, side: number): Point => ({
        x: from.x + along.x * way + right.x * side,
        y: from.y + along.y * way + right.y * side,
      });
      const [start, end] = [RADIUS + GAP, length - RADIUS - GAP];
      const outline = [
        at(start, aside - half),
        at(end - head.length, aside - half),
        at(end - head.length, aside - head.half),
        at(end, aside),
        at(end - head.length, aside + head.half),
        at(end - head.length, aside + half),
        at(start, aside + half),
      ];
      // In the middle, more than three would have their amounts on top of each other.
      const label = at(
        people.length > 3 ? start + (end - start) * 0.3 : length / 2,
        aside + half + 9 + 16 * Math.abs(right.x),
      );
      return [{ ...arrow, points: outline.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "), label }];
    }),
  };
}
