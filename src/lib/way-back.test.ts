import { describe, expect, it } from "vitest";
import { getMessages } from "@/lib/i18n";
import { pageName } from "./way-back";

const ID = "0192a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const de = getMessages("de");

describe("pageName", () => {
  it.each([
    ["/", "Übersicht"],
    ["/payments", "Zahlungen"],
    ["/check/rules", "Regeln für Hinweise"],
    [`/accounts/${ID}`, "Konto"],
    [`/accounts/${ID}/${ID}`, "Auszug"],
    [`/properties/${ID}`, "Immobilie"],
  ])("names %s", (path, name) => {
    expect(pageName(path, de)).toBe(name);
  });

  it.each(["/login", "/join", "/gibt-es-nicht", `/payments/${ID}`])("leaves out %s", (path) => {
    expect(pageName(path, de)).toBeNull();
  });
});
