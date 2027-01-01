import { expect, it } from "vitest";
import { flowChart, RADIUS, WIDTH } from "./flow-chart";

const PEOPLE = ["anna", "beat", "cora", "dana", "emil", "fina"];
const everyWay = (people: string[]) =>
  people.flatMap((from) => people.filter((to) => to !== from).map((to) => ({ from, to, amount: "100.00" })));

it.each([2, 3, 4, 5, 6])("keeps %i people apart and everything inside", (count) => {
  const people = PEOPLE.slice(0, count);
  const { places, arrows, height } = flowChart(people, everyWay(people));
  const points = [...places.values()];
  points.forEach((a, i) =>
    points.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(3 * RADIUS)),
  );
  expect(arrows).toHaveLength(count * (count - 1));
  const corners = arrows.flatMap((arrow) => arrow.points.split(" ").map((pair) => pair.split(",").map(Number)));
  for (const [x = -1, y = -1] of [
    ...corners,
    ...[...points, ...arrows.map(({ label }) => label)].map((p) => [p.x, p.y]),
  ]) {
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(WIDTH);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(height);
  }
});

it("draws an arrow as thick as its amount, and a tiny one still visible", () => {
  const { arrows } = flowChart(
    ["anna", "beat"],
    [
      { from: "anna", to: "beat", amount: "1000.00" },
      { from: "beat", to: "anna", amount: "500.00" },
      { from: "beat", to: "anna", amount: "0.05" },
    ],
  );
  // Side by side, so an arrow's shaft is as thick as the distance between its first and last corner.
  const thickness = arrows.map(({ points }) => {
    const ys = points.split(" ").map((pair) => Number(pair.split(",")[1]));
    return Math.abs((ys[0] ?? 0) - (ys.at(-1) ?? 0));
  });
  expect(thickness[0]).toBeCloseTo(14);
  expect(thickness[1]).toBeCloseTo(7);
  expect(thickness[2]).toBeCloseTo(1.5);
});

it("leaves out an arrow to somebody who isn't shown", () => {
  expect(flowChart(["anna", "beat"], [{ from: "anna", to: "cora", amount: "1.00" }]).arrows).toEqual([]);
});
