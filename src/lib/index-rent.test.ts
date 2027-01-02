import { describe, expect, it } from "vitest";
import { byIndex, earliestRaise, parseIndexMonth } from "./index-rent";

const change = (before: string, now: string) => ({
  ...{ base: "2020-12", from: { month: "2022-03", value: before }, to: { month: "2026-11", value: now } },
});

it("follows the index up and down, and never rises more than it", () => {
  expect(byIndex("1500.00", change("100.0", "104.0"))).toBe("1560.00");
  expect(byIndex("1560.00", change("104.0", "100.0"))).toBe("1500.00");
  expect(byIndex("1000.00", change("103.0", "103.5"))).toBe("1004.85");
  expect(byIndex("1500.00", change("104.0", "104.0"))).toBe("1500.00");
});

describe("the earliest day for a higher rent", () => {
  const rent = (firstDay: string, net = "1500.00") => ({
    ...{ propertyId: "flat", firstDay, net, additionalCosts: null, indexMonth: "2022-03" },
  });
  const earliest = (country: "CH" | "DE", today: string, ...rents: ReturnType<typeof rent>[]) =>
    earliestRaise(country, rents, rents[0] ?? rent("2022-04-01"), today);

  it("is after 30 days to the end of a month in Switzerland", () => {
    const since = rent("2022-04-01");
    expect(earliest("CH", "2027-01-01", since)).toBe("2027-02-01");
    expect(earliest("CH", "2027-01-02", since)).toBe("2027-03-01");
    expect(earliest("CH", "2026-12-31", since)).toBe("2027-02-01");
  });

  it("is the month after next in Germany, and a year after the last change", () => {
    expect(earliest("DE", "2026-12-31", rent("2022-04-01"))).toBe("2027-02-01");
    expect(earliest("DE", "2027-01-01", rent("2026-08-01"))).toBe("2027-08-01");
    expect(earliest("DE", "2027-01-01", rent("2026-08-15"))).toBe("2027-09-01");
    expect(earliest("DE", "2024-06-01", rent("2024-02-29"))).toBe("2025-03-01");
  });

  it("doesn't take new additional costs, or another property's rent, for a change", () => {
    const others = { ...rent("2026-12-01", "90.00"), propertyId: "garage" };
    const rents = [rent("2026-09-01"), others, rent("2022-04-01"), rent("2020-04-01", "1400.00")];
    expect(earliest("DE", "2027-01-01", ...rents)).toBe("2027-03-01");
  });
});

it("reads a month as people type it", () => {
  const read = (typed: string) => parseIndexMonth(typed, "2027-01-01");
  expect(["3.2022", " 03.2022 ", "12/2026", "1.2027"].map(read)).toEqual(["2022-03", "2022-03", "2026-12", "2027-01"]);
  expect(["", "13.2022", "0.2022", "2.2027", "2022"].map(read)).toEqual([null, null, null, null, null]);
});
