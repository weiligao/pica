import { describe, expect, it } from "vitest";
import { fill, formatDate, formatPeriod, getMessages } from "./index";

describe("fill", () => {
  it("fills in the placeholders it has a value for", () => {
    expect(fill("Hallo {name}, {other}", { name: "Anna" })).toBe("Hallo Anna, {other}");
  });
});

describe("formatDate", () => {
  it("writes the Swiss day in the language of the page", () => {
    expect(formatDate(new Date("2026-12-31T23:30:00Z"), getMessages("de"))).toBe("1. Januar 2027");
  });
});

describe("formatPeriod", () => {
  it("has only normal spaces, as in a browser", () => {
    expect(formatPeriod({ firstDay: "2026-08-01", lastDay: "2026-09-30" }, getMessages("de"))).toBe(
      "1. August – 30. September 2026",
    );
  });
});
