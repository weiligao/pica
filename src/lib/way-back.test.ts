import { describe, expect, it } from "vitest";
import { getMessages } from "@/lib/i18n";
import { pageName } from "./way-back";

const ID = "0192a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const en = getMessages("en");

describe("pageName", () => {
  it.each([
    ["/", "Overview"],
    ["/payments", "Payments"],
    ["/check/rules", "Rules for alerts"],
    [`/accounts/${ID}`, "Account"],
    [`/accounts/${ID}/${ID}`, "Statement"],
    [`/properties/${ID}`, "Property"],
  ])("names %s", (path, name) => {
    expect(pageName(path, en)).toBe(name);
  });

  it.each(["/login", "/join", "/nothing-here", `/payments/${ID}`])("leaves out %s", (path) => {
    expect(pageName(path, en)).toBeNull();
  });
});
