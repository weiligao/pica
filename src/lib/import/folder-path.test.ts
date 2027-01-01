import { expect, it } from "vitest";
import { cleanPath } from "./folder-path";

it.each([
  ["Familie/Finanzen", "Familie/Finanzen"],
  [" /Familie / Finanzen/ ", "Familie/Finanzen"],
  ["Familie\\Finanzen", "Familie/Finanzen"],
  ["Finanzen/Inbox", "Finanzen"],
  ["Finanzen/inbox/", "Finanzen"],
])("understands %j", (typed, path) => {
  expect(cleanPath(typed)).toBe(path);
});

it.each(["", " / ", "Inbox", "../Finanzen", "a/./b", "https://example.com/a", "a\nb", "a".repeat(401)])(
  "refuses %j",
  (typed) => {
    expect(cleanPath(typed)).toBeNull();
  },
);
