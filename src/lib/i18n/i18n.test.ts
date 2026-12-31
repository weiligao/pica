import { describe, expect, it } from "vitest";
import { getMessages, type Messages } from ".";
import { PUBLIC_LOCALES } from "./locale";

function allStrings(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  return Object.values(value as Messages).flatMap(allStrings);
}

describe("i18n", () => {
  it.each(PUBLIC_LOCALES)("has its own texts in %s, none of them empty", (locale) => {
    const messages = getMessages(locale);
    expect(messages.locale).toBe(locale);
    expect(allStrings(messages).filter((text) => text.trim() === "")).toEqual([]);
  });

  it("falls back to German for a language without texts", () => {
    expect(getMessages("en").locale).toBe("de");
  });
});
