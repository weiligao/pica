import { afterAll, beforeAll, expect, it } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import type { Category } from "@/lib/categories";
import { useDatabase } from "@/server/db/client";
import { accounts, companyExpenses, documents, payments, statements, terms } from "@/server/db/schema";
import { loansLeftOut, regularFor } from "@/server/regular";

// With a real database, for access and for what doesn't count.
let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());

it("finds what is regular, without transfers, work expenses and what a salary paid back", async () => {
  const family = await addSampleFamily(local.db);
  /** One each month from September to December. Returns the payments' IDs. */
  const add = async (accountId: string, rows: [amount: string, payee: string, category?: Category][]) => {
    const documentId = crypto.randomUUID();
    const file = { id: documentId, onedriveId: documentId, name: "a.pdf", folder: "a", status: "filed" } as const;
    await local.db.insert(documents).values(file);
    const statementId = crypto.randomUUID();
    const period = { firstDay: "2026-01-01", lastDay: "2026-12-31", opening: "0.00", closing: "0.00" };
    await local.db.insert(statements).values({ id: statementId, accountId, documentId, ...period });
    const added = rows.flatMap(([amount, payee, category], i) =>
      ["09", "10", "11", "12"].map((month, j) => ({
        ...{ id: crypto.randomUUID(), statementId, position: i * 4 + j, text: payee },
        ...{ day: `2026-${month}-15`, amount, payee, category },
      })),
    );
    await local.db.insert(payments).values(added);
    return added.map(({ id }) => id);
  };
  const ids = await add(family.everyday, [
    ["5000.00", "Beispiel AG", "income"],
    ["-64.00", "Musterbahn", "transport"],
    ["-20.00", "Musterabo", "leisure"],
    ["-300.00", "Sparen"],
  ]);
  await add(family.beatSavings, [["300.00", "Anna"]]);
  // Each salary paid that month's expense back.
  await local.db
    .insert(companyExpenses)
    .values([4, 5, 6, 7].map((i) => ({ paymentId: ids[i] ?? "", salaryId: ids[i - 4] ?? "" })));

  const found = await regularFor("beat");
  expect(found.map(({ payment, amount }) => [payment.payee, payment.holder?.id, amount]).sort()).toEqual([
    ["Beispiel AG", "anna", "4936.00"],
    ["Musterabo", "anna", "-20.00"],
  ]);
  expect(await regularFor("nobody")).toEqual([]);

  // A mortgage's interest is known from its notice, until a regular payment pays it.
  const [bank] = await local.db.query.banks.findMany();
  const mortgage = crypto.randomUUID();
  const notice = crypto.randomUUID();
  const account = { id: mortgage, bankId: bank?.id ?? "", lastDigits: "8888", currency: "CHF", fileLabel: mortgage };
  await local.db.insert(accounts).values({ ...account, type: "mortgage", holderId: "beat" });
  const day = { firstDay: "2026-12-15", lastDay: "2026-12-15", closing: "-1000.00", kind: "loan" } as const;
  const file = { id: notice, onedriveId: notice, name: "b.pdf", folder: "b", status: "filed" } as const;
  await local.db.insert(documents).values(file);
  await local.db.insert(statements).values({ id: notice, accountId: mortgage, documentId: notice, ...day });
  const quarter = { interestFrom: "2026-10-01", interestTo: "2026-12-15" };
  await local.db.insert(terms).values({ statementId: notice, interest: "77.00", ...quarter });
  expect(await loansLeftOut("beat", found)).toMatchObject([
    { account: { id: mortgage }, interest: "77.00", firstDay: "2026-10-01", lastDay: "2026-12-15", people: ["beat"] },
  ]);
  expect(await loansLeftOut("nobody", found)).toEqual([]);
  await add(family.open, [["-77.00", "Musterbank"]]);
  expect(await loansLeftOut("beat", await regularFor("beat"))).toEqual([]);
});
