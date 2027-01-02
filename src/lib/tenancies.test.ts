import { describe, expect, it } from "vitest";
import { depositProblem, isOver, rentsOn, totalRent } from "./tenancies";

const rent = (propertyId: string, firstDay: string, net: string, additionalCosts: string | null = null) => ({
  ...{ propertyId, firstDay, net, additionalCosts, indexMonth: null },
});

describe("a tenancy", () => {
  it("is over from the day after its last", () => {
    expect(isOver({ lastDay: "2026-12-31" }, "2026-12-31")).toBe(false);
    expect(isOver({ lastDay: "2026-12-31" }, "2027-01-01")).toBe(true);
    expect(isOver({ lastDay: null }, "2027-01-01")).toBe(false);
  });

  it("has for each property the rent that counts on a day", () => {
    const rents = [
      rent("flat", "2027-04-01", "1600.00"),
      rent("garage", "2026-01-01", "150.00"),
      rent("flat", "2025-01-01", "1500.00", "200.00"),
    ];
    const on = (day: string) => rentsOn({ rents }, day, ["flat", "garage", "other"]).map(({ net }) => net);
    expect(on("2027-03-31")).toEqual(["1500.00", "150.00"]);
    expect(on("2027-04-01")).toEqual(["1600.00", "150.00"]);
    // Before it starts, what was agreed.
    expect(on("2024-12-31")).toEqual(["1500.00", "150.00"]);
    expect(totalRent(rentsOn({ rents }, "2027-01-01", ["flat", "garage"]))).toBe("1850.00");
  });
});

describe("a deposit", () => {
  const deposit = {
    ...{ agreed: "4500.00", bank: null, isTenants: true, paidOn: "2025-01-01", returnedOn: null },
    ...{ balance: null, balanceDay: null },
  };
  it.each([
    ["nothing is known of the balance", {}, false, null],
    ["it was never paid", { paidOn: null }, false, "unpaid"],
    ["less is there", { balance: "4499.99" }, false, "short"],
    ["all is there", { balance: "4500.00" }, false, null],
    ["the tenancy is over", {}, true, "notReturned"],
    ["it was returned", { returnedOn: "2026-01-01", balance: "0.00" }, true, null],
  ])("is pointed out or not: %s", (_, change, isTenancyOver, problem) => {
    expect(depositProblem({ ...deposit, ...change }, isTenancyOver)).toBe(problem);
  });
});
