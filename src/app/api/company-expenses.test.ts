import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { PATCH as MARK } from "@/app/api/company-expenses/[id]/route";
import { DELETE, PATCH as REPAY } from "@/app/api/company-expenses/route";
import { sessionUser } from "@/server/auth/session";
import { markedPayments, salariesFor } from "@/server/company-expenses";
import { useDatabase } from "@/server/db/client";
import { companyExpenses, documents, payments, statements } from "@/server/db/schema";
import { statementWithPayments } from "@/server/figures";
import { findPayments } from "@/server/payments";

// The routes with a real database. Who is signed in is faked; sign-in.test.ts has real sessions.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

const HOTEL = crypto.randomUUID();
const SHOP = crypto.randomUUID();
const REPAYMENT = crypto.randomUUID();

let local: Awaited<ReturnType<typeof createLocalDb>>;
let statementId: string;
let beatSavings: string;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  const family = await addSampleFamily(local.db);
  const accountId = family.everyday;
  beatSavings = family.beatSavings;
  const documentId = crypto.randomUUID();
  await local.db
    .insert(documents)
    .values({ id: documentId, onedriveId: "a", name: "a.pdf", folder: "a", status: "filed" });
  statementId = crypto.randomUUID();
  const period = { firstDay: "2026-11-01", lastDay: "2026-11-30", opening: "100.00", closing: "90.00" };
  await local.db.insert(statements).values({ id: statementId, accountId, documentId, ...period });
  await local.db.insert(payments).values([
    { statementId, id: HOTEL, position: 0, day: "2026-11-02", amount: "-180.00", text: "Hotel" },
    { statementId, id: SHOP, position: 1, day: "2026-11-03", amount: "-10.00", text: "Laden" },
    { statementId, id: REPAYMENT, position: 2, day: "2026-11-25", amount: "180.00", text: "Spesen" },
  ]);
});

function request(userId: string | null, body: unknown, origin = "https://pica.example") {
  vi.mocked(sessionUser).mockResolvedValue(
    userId === null ? null : { id: userId, name: userId, isOwner: userId === "anna" },
  );
  return new Request("https://pica.example/api/company-expenses", {
    method: "PATCH",
    headers: { origin },
    body: JSON.stringify(body),
  });
}
const mark = async (userId: string | null, id: string, body: unknown = { isCompanyExpense: true }, origin?: string) =>
  (await MARK(request(userId, body, origin), { params: Promise.resolve({ id }) })).status;
const repay = async (userId: string | null, body: unknown, origin?: string) =>
  (await REPAY(request(userId, body, origin), {})).status;
const marked = async () => (await markedPayments("anna")).map(({ id, isRepaid }) => [id, isRepaid]);

it("lets everybody mark a payment and take the mark away, as often as they like", async () => {
  expect(await mark("beat", HOTEL)).toBe(200);
  expect(await mark("anna", HOTEL)).toBe(200);
  expect(await markedPayments("beat")).toMatchObject([
    { id: HOTEL, amount: "-180.00", currency: "CHF", isRepaid: false, holder: { id: "anna" } },
  ]);
  expect((await statementWithPayments("anna", statementId))?.payments.map((each) => each.isCompanyExpense)).toEqual([
    true,
    false,
    false,
  ]);
  expect(await mark("beat", HOTEL, { isCompanyExpense: false })).toBe(200);
  expect(await mark("beat", HOTEL, { isCompanyExpense: false })).toBe(200);
  expect(await marked()).toEqual([]);
});

it("notes what was paid back, only for marked payments, and keeps it if somebody marks one again", async () => {
  await mark("anna", HOTEL);
  expect(await repay("beat", { paymentIds: [HOTEL, SHOP], isRepaid: true })).toBe(200);
  await mark("anna", HOTEL);
  expect(await marked()).toEqual([[HOTEL, true]]);
  expect(await repay("anna", { paymentIds: [HOTEL], isRepaid: false })).toBe(200);
  expect(await marked()).toEqual([[HOTEL, false]]);
  expect(await repay("anna", { paymentIds: [SHOP], isRepaid: true })).toBe(404);
});

it("makes declined expenses the family's own again, and leaves the others", async () => {
  await mark("anna", HOTEL);
  await mark("anna", SHOP);
  const declined = async (body: unknown, userId: string | null = "beat") =>
    (await DELETE(request(userId, body), {})).status;
  expect(await declined({ paymentIds: [HOTEL] }, null)).toBe(401);
  expect(await declined({ paymentIds: [] })).toBe(400);
  expect(await declined({ paymentIds: [HOTEL] })).toBe(200);
  expect(await declined({ paymentIds: [HOTEL] })).toBe(404);
  expect(await marked()).toEqual([[SHOP, false]]);
  expect((await findPayments("anna")).sums).toMatchObject({ out: { converted: "-180.00" }, companyExpenses: 1 });
});

it("counts neither expenses nor repayments as the family's money in or out", async () => {
  await mark("anna", HOTEL);
  await mark("anna", REPAYMENT);
  const all = { in: { converted: "0.00" }, out: { converted: "-10.00" }, leftOut: 0, companyExpenses: 2 };
  const found = await findPayments("anna");
  expect(found).toMatchObject({ total: 3, sums: all });
  expect(found.sums?.monthly).toMatchObject([{ amount: "-10.00" }]);
  expect(found.payments.map(({ isCompanyExpense }) => isCompanyExpense)).toEqual([true, false, true]);
});

it("leaves the part of a salary that paid expenses back out of the income", async () => {
  await local.db.update(payments).set({ amount: "5180.00", category: "income" }).where(eq(payments.id, REPAYMENT));
  await mark("anna", HOTEL);
  const withSalary = { paymentIds: [HOTEL, SHOP], salaryId: REPAYMENT };
  expect(await repay("beat", withSalary)).toBe(200);
  expect(await markedPayments("anna")).toMatchObject([{ id: HOTEL, isRepaid: true, salaryDay: "2026-11-25" }]);
  expect(await salariesFor("anna")).toMatchObject([{ id: REPAYMENT, left: "5000.00", holderId: "anna" }]);
  const { sums, payments: listed } = await findPayments("anna");
  expect(sums).toMatchObject({ in: { converted: "5000.00" }, companyExpenses: 1, hasSalaryParts: true });
  expect(listed[0]?.amount).toBe("5180.00");
  const onStatement = (await statementWithPayments("anna", statementId))?.payments;
  expect(onStatement?.map(({ repaidPart }) => repaidPart)).toEqual([null, null, "180.00"]);
  // It can't be a repayment as a whole, too.
  expect(await mark("anna", REPAYMENT)).toBe(404);

  expect(await repay("anna", { paymentIds: [HOTEL], isRepaid: true })).toBe(200);
  expect((await findPayments("anna")).sums).toMatchObject({ in: { converted: "5180.00" }, hasSalaryParts: false });
  expect(await repay("anna", withSalary)).toBe(200);
  await local.db.delete(payments).where(eq(payments.id, REPAYMENT));
  expect(await marked()).toEqual([[HOTEL, false]]);
});

it("refuses a salary that is too low for all its expenses, somebody else's, or none", async () => {
  await mark("anna", HOTEL);
  await mark("anna", SHOP);
  expect(await repay("anna", { paymentIds: [SHOP], salaryId: REPAYMENT })).toBe(200);
  expect(await repay("anna", { paymentIds: [HOTEL], salaryId: REPAYMENT })).toBe(404);
  expect(await repay("anna", { paymentIds: [HOTEL], salaryId: crypto.randomUUID() })).toBe(404);
  expect(await repay("anna", { paymentIds: [HOTEL], salaryId: SHOP })).toBe(404);
  const [other] = await local.db
    .insert(statements)
    .values({
      ...{ accountId: beatSavings, firstDay: "2026-11-01", lastDay: "2026-11-30" },
      ...{ opening: "0", closing: "0", documentId: (await local.db.select().from(documents))[0]?.id ?? "" },
    })
    .returning();
  const beats = { id: crypto.randomUUID(), statementId: other?.id ?? "", position: 0, day: "2026-11-25" };
  await local.db.insert(payments).values({ ...beats, amount: "5000.00", text: "Lohn", category: "income" });
  expect(await repay("anna", { paymentIds: [HOTEL], salaryId: beats.id })).toBe(404);
  expect(await marked()).toEqual([
    [HOTEL, false],
    [SHOP, true],
  ]);
});

it("goes with an undone import", async () => {
  await mark("anna", HOTEL);
  await local.db.delete(statements).where(eq(statements.id, statementId));
  expect(await local.db.$count(companyExpenses)).toBe(0);
});

it("refuses wrong input, unknown payments, strangers and other sites", async () => {
  expect(await mark("anna", HOTEL, { isCompanyExpense: "yes" })).toBe(400);
  for (const id of [crypto.randomUUID(), "x"]) {
    expect(await mark("anna", id)).toBe(404);
  }
  expect(await mark(null, HOTEL)).toBe(401);
  expect(await mark("anna", HOTEL, undefined, "https://evil.example")).toBe(403);
  const right = { paymentIds: [HOTEL], isRepaid: true };
  expect(await repay("anna", { ...right, paymentIds: [] })).toBe(400);
  expect(await repay(null, right)).toBe(401);
  expect(await repay("anna", right, "https://evil.example")).toBe(403);
  expect(await marked()).toEqual([]);
});
