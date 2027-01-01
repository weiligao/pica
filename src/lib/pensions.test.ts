import { expect, it } from "vitest";
import { perMonth } from "./pensions";

it("shows a yearly pension a month, rounded to the cent", () => {
  expect(perMonth("25200.00", "year")).toBe("2100.00");
  expect(perMonth("10000.00", "year")).toBe("833.33");
  expect(perMonth("0.06", "year")).toBe("0.01");
  expect(perMonth("2100.50", "month")).toBe("2100.50");
});
