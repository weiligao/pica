import { describe, expect, it } from "vitest";
import { plainNumber, shortenNumbers } from "./numbers";

describe("plainNumber", () => {
  it("is the same however a number is printed", () => {
    expect(plainNumber("ch00 0000 0000-0000.0123 4")).toBe("CH0000000000000001234");
  });
});

describe("shortenNumbers", () => {
  it.each([
    ["To CH00 0000 0000 0000 0123 4 MUSTER AG", "To …1234 MUSTER AG"],
    ["To CH0000000000000001234, rent", "To …1234, rent"],
    ["FR00 2004 1010 0505 0001 3M02 606 Muster", "…2606 Muster"],
    ["Card 1111 2222 3333 4445 Corner Shop", "Card …4445 Corner Shop"],
    ["Order 12345678", "Order …5678"],
    ["To CH00.0000.0000.0000.0123.4", "To …1234"],
    ["To ch00  0000\u00a00000 0000 0123 4", "To …1234"],
    ["Card 1111/2222/3333/4445", "Card …4445"],
    ["Card 1111 - 2222 - 3333 - 4445", "Card …4445"],
    ["Auszug_CH0000000000000001234_2026.pdf", "Auszug_…1234_2026.pdf"],
  ])("shortens %j", (text, short) => {
    expect(shortenNumbers(text)).toBe(short);
  });

  it.each([
    "Corner Shop 2026-11-30 14:22",
    "05.11.2026 CHF 1'234.50",
    "Invoice 1234567",
    "8001 Zurich",
    "01.11.2026 30.11.2026",
    "30/11/2026 1.234.567,89",
    "Auszug_20261130.pdf",
    "12 345 678.90",
  ])("leaves %j", (text) => {
    expect(shortenNumbers(text)).toBe(text);
  });
});
