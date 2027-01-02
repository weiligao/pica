import { expect, it } from "vitest";
import { findLocale } from "./locale";

it("knows only the languages with pages", () => {
  expect(findLocale("zh")).toBe("zh");
  expect(findLocale("fr")).toBeUndefined();
  expect(findLocale(undefined)).toBeUndefined();
});
