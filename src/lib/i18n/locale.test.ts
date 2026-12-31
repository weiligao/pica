import { describe, expect, it } from "vitest";
import { findLocale, localePath } from "./locale";

describe("localePath", () => {
  it("leaves German addresses as they are", () => {
    expect(localePath("de", "/")).toBe("/");
    expect(localePath("de", "/legal")).toBe("/legal");
  });

  it("puts another language first, without a slash after it on the home page", () => {
    expect(localePath("en", "/")).toBe("/en");
    expect(localePath("en", "/legal")).toBe("/en/legal");
  });
});

describe("findLocale", () => {
  it("knows only the languages with pages", () => {
    expect(findLocale("de")).toBe("de");
    expect(findLocale("en")).toBeUndefined();
    expect(findLocale("en", ["de", "en"])).toBe("en");
    expect(findLocale(undefined)).toBeUndefined();
  });
});
