import { describe, expect, it } from "vitest";
import { getMessages } from ".";
import { en } from "./en";
import { LOCALES } from "./locale";

/** Every text by where it is, such as ".home.title". */
function allTexts(value: unknown, path = ""): [string, string][] {
  return typeof value === "string"
    ? [[path, value]]
    : Object.entries(value as object).flatMap(([key, part]) => allTexts(part, `${path}.${key}`));
}
const placeholders = (text: string | undefined) => text?.match(/\{\w+\}/g)?.sort();

describe("i18n", () => {
  it.each(LOCALES)("has its own texts in %s, none of them empty", (locale) => {
    const messages = getMessages(locale);
    expect(messages.locale).toBe(locale);
    expect(allTexts(messages).filter(([, text]) => text.trim() === "")).toEqual([]);
  });

  it.each(LOCALES)("fills in the same things in %s", (locale) => {
    const texts = new Map(allTexts(getMessages(locale)));
    const source = allTexts(en);
    expect(texts.size).toBe(source.length);
    for (const [path, text] of source) {
      expect([path, placeholders(texts.get(path))]).toEqual([path, placeholders(text)]);
    }
  });
});
