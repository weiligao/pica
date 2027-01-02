import { describe, expect, it } from "vitest";
import { priceGains, type PricedSnapshot, type PricedTrade } from "./price-gains";

const A = { name: "A", isin: null, currency: "USD", isPriceInPercent: false };
const held = (day: string, units: string | null, price = "10.00", purchasePrice: string | null = null) =>
  ({
    day,
    positions: units === "0" ? [] : [{ ...A, units, price, purchasePrice }],
  }) satisfies PricedSnapshot;
const trade = (
  kind: PricedTrade["kind"],
  day: string,
  units: string,
  price: string | null,
  other = {},
): PricedTrade => ({
  ...{ ...A, kind, day, units, price },
  ...other,
});
const gainsOf = (snapshots: PricedSnapshot[], trades: PricedTrade[]) => priceGains(snapshots, trades).get("a");

describe("what a security gained by its price", () => {
  it("is realized for what was sold, and unrealized for what is left, both against the average cost", () => {
    const trades = [
      trade("buy", "2026-01-10", "10", "8.00"),
      trade("buy", "2026-02-10", "10", "12.00"),
      trade("sell", "2026-03-10", "5", "14.00"),
    ];
    expect(gainsOf([held("2026-12-31", "15", "11.00")], trades)).toEqual({
      ...{ currency: "USD", realized: "20.00", unrealized: "15.00", isIncomplete: false },
    });
  });

  it("starts with the purchase price of the first statement if the purchase is older", () => {
    const snapshots = [held("2025-12-31", "10", "9.00", "6.00"), held("2026-12-31", "6", "11.00")];
    expect(gainsOf(snapshots, [trade("sell", "2026-03-10", "4", "10.00")])).toMatchObject({
      ...{ realized: "16.00", unrealized: "30.00", isIncomplete: false },
    });
  });

  it("keeps the cost through a split", () => {
    const trades = [trade("buy", "2026-01-10", "10", "8.00"), trade("exchange_in", "2026-02-10", "10", null)];
    expect(gainsOf([held("2026-12-31", "20", "5.00")], trades)).toMatchObject({ unrealized: "20.00" });
  });

  it("counts a bond's price in percent, and a loss", () => {
    const inPercent = { isPriceInPercent: true };
    const bond = {
      day: "2026-12-31",
      positions: [{ ...A, ...inPercent, units: "5000", price: "97.5", purchasePrice: null }],
    };
    expect(gainsOf([bond], [trade("buy", "2026-01-10", "5000", "98.5", inPercent)])).toMatchObject({
      unrealized: "-50.00",
    });
  });

  it("is all realized if nothing is left", () => {
    const trades = [trade("buy", "2026-01-10", "3", "8.00"), trade("sell", "2026-03-10", "3", "9.50")];
    expect(gainsOf([held("2026-12-31", "0")], trades)).toMatchObject({ realized: "4.50", unrealized: null });
  });
});

describe("a gain nobody can know", () => {
  it.each<[string, PricedSnapshot[], PricedTrade[]]>([
    ["of units held before the first document", [held("2026-12-31", "10")], []],
    ["of units from another depot", [held("2026-12-31", "10")], [trade("transfer_in", "2026-01-10", "10", null)]],
    ["without the price of a purchase", [held("2026-12-31", "10")], [trade("buy", "2026-01-10", "10", null)]],
    ["with a purchase missing", [held("2026-12-31", "10")], [trade("buy", "2026-01-10", "9", "8.00")]],
    ["in two currencies", [held("2026-12-31", "10")], [trade("buy", "2026-01-10", "10", "8.00", { currency: "CHF" })]],
  ])("is left open: %s", (_what, snapshots, trades) => {
    expect(gainsOf(snapshots, trades)).toMatchObject({ realized: null, unrealized: null, isIncomplete: true });
  });

  it("is still known for what is left if the statement prints the purchase price", () => {
    const sold = [trade("sell", "2026-01-10", "1", "8.00")];
    expect(gainsOf([held("2026-12-31", "10", "10.00", "7.00")], sold)).toMatchObject({
      ...{ realized: null, unrealized: "30.00", isIncomplete: true },
    });
  });
});
