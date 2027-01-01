import { describe, expect, it } from "vitest";
import { websiteFrom } from "./website";

describe("websiteFrom", () => {
  it.each([
    ["musterbank.example", "https://musterbank.example/"],
    [" https://login.musterbank.example/de?app=1#start ", "https://login.musterbank.example/de?app=1#start"],
    ["HTTPS://Musterbank.Example", "https://musterbank.example/"],
    ["musterbank.example:8443/login", "https://musterbank.example:8443/login"],
    // Letters that only look like Latin ones show as what they are.
    ["https://mustеrbank.example", "https://xn--mustrbank-j0h.example/"],
  ])("completes %s", (typed, address) => {
    expect(websiteFrom(typed)).toBe(address);
    expect(websiteFrom(address)).toBe(address);
  });

  it.each([
    "",
    "http://musterbank.example",
    "ftp://musterbank.example",
    "javascript:alert(1)",
    "data:text/html,x",
    "mailto:info@musterbank.example",
    "https://musterbank.example@evil.example",
    "https://:secret@musterbank.example",
    "Muster Bank",
    "musterbank",
    `musterbank.example/${"x".repeat(500)}`,
  ])("refuses %s", (typed) => {
    expect(websiteFrom(typed)).toBeNull();
  });
});
