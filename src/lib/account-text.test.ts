import { expect, it } from "vitest";
import { accountLine, accountName } from "./account-text";
import { getMessages } from "./i18n";

const de = getMessages("de");
const account = { bank: "Musterbank", type: "savings", lastDigits: "1234", currency: "CHF" } as const;

it("shows the type until somebody chooses a name, which then moves to the second line", () => {
  expect(accountName({ ...account, name: null }, de)).toBe("Sparkonto");
  expect(accountLine({ ...account, name: null }, de)).toBe("Musterbank ·· 1234 · CHF");
  expect(accountName({ ...account, name: "Ferien" }, de)).toBe("Ferien");
  expect(accountLine({ ...account, name: "Ferien" }, de)).toBe("Sparkonto · Musterbank ·· 1234 · CHF");
});
