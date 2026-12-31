import { describe, expect, it } from "vitest";
import { problems } from "./check-private-data.mjs";

// Put together here, so that this file passes the check itself. Both are published examples, not real accounts.
const IBAN = ["CH93", "0076", "2011", "6238", "5295", "7"].join(" ");
const CARD = ["4111", "1111", "1111", "1111"].join(" ");

describe("the private data check", () => {
  it.each(["a.pdf", "docs/export.CSV", "photo.png", ".env.local", "server.pem"])("rejects the file %s", (file) => {
    expect(problems(file, "")).toHaveLength(1);
  });

  it("finds account and card numbers, and doesn't repeat them", () => {
    for (const number of [IBAN, IBAN.replaceAll(" ", ""), CARD, CARD.replaceAll(" ", "-")]) {
      const found = problems("src/a.ts", `first line\nnumber ${number} here`);
      expect(found).toEqual([expect.stringMatching(/^src\/a\.ts:2: contains/)]);
      expect(found.join()).not.toContain(number);
    }
  });

  it("lets numbers with a wrong checksum, the icons and lockfiles through", () => {
    expect(problems("src/a.ts", IBAN.replace("93", "94"))).toEqual([]);
    expect(problems("src/a.ts", CARD.replace("4111", "4112"))).toEqual([]);
    expect(problems("public/icon-512.png", "")).toEqual([]);
    expect(problems("package-lock.json", CARD)).toEqual([]);
  });
});
