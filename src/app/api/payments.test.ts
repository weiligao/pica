import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { POST } from "@/app/api/payments/route";
import type { FoundPayments } from "@/lib/payments";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import { commonCategories, paymentYears } from "@/server/payments";
import { documents, payeeCategories, paymentCategories, payments, rateLimits, statements } from "@/server/db/schema";

// The route with a real database. Who is signed in is faked; sign-in.test.ts has real sessions.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;

async function addPayments(accountId: string, month: string, rows: [day: string, text: string, amount: string][]) {
  const [document] = await local.db
    .insert(documents)
    .values({ onedriveId: crypto.randomUUID(), name: "a.pdf", folder: "x", status: "filed" })
    .returning();
  const period = { firstDay: `${month}-01`, lastDay: `${month}-28`, opening: "0", closing: "0" };
  const [statement] = await local.db
    .insert(statements)
    .values({ accountId, documentId: document?.id ?? "", ...period })
    .returning();
  await local.db
    .insert(payments)
    .values(
      rows.map(([day, text, amount], position) => ({ statementId: statement?.id ?? "", position, day, text, amount })),
    );
}

beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
  family = await addSampleFamily(local.db);
  await addPayments(family.everyday, "2026-11", [
    ["2026-11-02", "Miete Musterstrasse", "-1800.00"],
    ["2026-11-14", "LADEN an der Ecke", "-45.60"],
    ["2026-11-14", "Bäckerei 100% Korn", "-4.50"],
    ["2026-11-25", "Lohn Beispiel AG", "5250.50"],
  ]);
  await addPayments(family.beatSavings, "2026-10", [["2026-10-28", "Zins", "45.60"]]);
  await addPayments(family.open, "2026-11", [["2026-11-20", "Zins Ferien", "0.35"]]);
}, 60_000);
afterAll(() => local.client.close());

async function post(userId: string | null, body: unknown, origin = "https://pica.example") {
  await local.db.delete(rateLimits);
  vi.mocked(sessionUser).mockResolvedValue(
    userId === null ? null : { id: userId, name: userId, isOwner: userId === "anna" },
  );
  const response = await POST(
    new Request("https://pica.example/api/payments", {
      method: "POST",
      headers: { origin },
      body: JSON.stringify(body),
    }),
    {},
  );
  return { status: response.status, body: (await response.json()) as FoundPayments };
}
const textsOf = async (filters: object) => (await post("anna", { filters })).body.payments.map(({ text }) => text);

it("lists the payments of all accounts, newest first, to everybody in the family", async () => {
  const all = [
    "Lohn Beispiel AG",
    "Zins Ferien",
    "Bäckerei 100% Korn",
    "LADEN an der Ecke",
    "Miete Musterstrasse",
    "Zins",
  ];
  expect(await textsOf({})).toEqual(all);
  const { status, body } = await post("beat", { filters: {} });
  expect(status).toBe(200);
  expect(body.total).toBe(6);
  expect(body.payments[0]).toMatchObject({
    day: "2026-11-25",
    amount: "5250.50",
    account: { id: family.everyday, bank: "Musterbank", type: "everyday", lastDigits: "1234", currency: "CHF" },
  });
});

it.each([
  ["a word, in capitals or not", "laden", ["LADEN an der Ecke"]],
  ["an umlaut in capitals", "BÄCK", ["Bäckerei 100% Korn"]],
  ["every word, in any order", "ecke laden", ["LADEN an der Ecke"]],
  ["nothing if one word is missing", "laden miete", []],
  ["an amount, whether it came or went", "45.6", ["LADEN an der Ecke", "Zins"]],
  ["an amount with a separator", "1'800", ["Miete Musterstrasse"]],
  ["a percent sign as itself", "%", ["Bäckerei 100% Korn"]],
  ["an underscore as itself", "_", []],
])("finds %s", async (_, text, found) => {
  expect(await textsOf({ text })).toEqual(found);
});

it("filters by account, person, days and direction, also together", async () => {
  expect(await textsOf({ accountIds: [family.beatSavings] })).toEqual(["Zins"]);
  expect(await textsOf({ holders: ["beat"] })).toEqual(["Zins"]);
  expect(await textsOf({ holders: ["open"] })).toEqual(["Zins Ferien"]);
  expect(await textsOf({ firstDay: "2026-11-14", lastDay: "2026-11-20" })).toEqual([
    "Zins Ferien",
    "Bäckerei 100% Korn",
    "LADEN an der Ecke",
  ]);
  expect(await textsOf({ direction: "in" })).toEqual(["Lohn Beispiel AG", "Zins Ferien", "Zins"]);
  expect(await textsOf({ direction: "out", text: "miete" })).toEqual(["Miete Musterstrasse"]);
  expect(await textsOf({ direction: "in", holders: ["anna"], text: "zins" })).toEqual([]);
});

it("finds what matches any choice of each filter", async () => {
  expect(await textsOf({ holders: ["beat", "open"] })).toEqual(["Zins Ferien", "Zins"]);
  expect(await textsOf({ accountIds: [family.beatSavings, family.open], direction: "in" })).toEqual([
    "Zins Ferien",
    "Zins",
  ]);
  expect(await textsOf({ holders: ["beat", "anna"], text: "zins" })).toEqual(["Zins"]);
});

it("filters by the category that counts, or by none", async () => {
  const [shop] = await local.db
    .update(payments)
    .set({ payee: "Laden", category: "shopping" })
    .where(eq(payments.text, "LADEN an der Ecke"))
    .returning();
  await local.db.update(payments).set({ category: "income" }).where(eq(payments.text, "Lohn Beispiel AG"));
  expect(await textsOf({ categories: ["shopping"] })).toEqual(["LADEN an der Ecke"]);
  expect(await textsOf({ categories: ["open"] })).toEqual([
    "Zins Ferien",
    "Bäckerei 100% Korn",
    "Miete Musterstrasse",
    "Zins",
  ]);
  expect(await commonCategories("anna")).toEqual(["open", "income", "shopping"]);
  expect(await textsOf({ categories: ["income", "shopping"] })).toEqual(["Lohn Beispiel AG", "LADEN an der Ecke"]);
  expect(await textsOf({ categories: ["income", "open"], direction: "in" })).toHaveLength(3);
  await local.db.insert(payeeCategories).values({ payee: "laden", category: "groceries" });
  expect(await textsOf({ categories: ["shopping"] })).toEqual([]);
  const { body } = await post("anna", { filters: { categories: ["groceries"], direction: "out" } });
  expect(body).toMatchObject({ total: 1, payments: [{ category: "groceries" }] });
  await local.db.insert(paymentCategories).values({ paymentId: shop?.id ?? "", category: "leisure" });
  expect(await textsOf({ categories: ["groceries"] })).toEqual([]);
  expect(await textsOf({ categories: ["leisure"] })).toEqual(["LADEN an der Ecke"]);
  expect((await post("anna", { filters: { categories: ["made-up"] } })).status).toBe(400);
});

it("adds up what was found, without transfers between the accounts looked at", async () => {
  const sumsOf = async (filters: object) => (await post("anna", { filters })).body.sums;
  await addPayments(family.everyday, "2026-05", [
    ["2026-05-04", "An Beat", "-200.00"],
    ["2026-05-05", "Einkauf", "-30.00"],
  ]);
  await addPayments(family.beatSavings, "2026-05", [["2026-05-05", "Von Anna", "200.00"]]);
  await local.db.update(payments).set({ category: "family_transfer" }).where(eq(payments.text, "An Beat"));
  const may = { firstDay: "2026-05-01", lastDay: "2026-05-31" };
  expect(await sumsOf(may)).toMatchObject({
    currency: "CHF",
    in: { converted: "0.00" },
    out: { converted: "-30.00" },
    both: { converted: "-30.00" },
    leftOut: 2,
  });
  // For one person or account, money to another is money out.
  const annas = { out: { converted: "-230.00" }, leftOut: 0 };
  expect(await sumsOf({ ...may, holders: ["anna"] })).toMatchObject(annas);
  expect(await sumsOf({ ...may, accountIds: [family.everyday] })).toMatchObject(annas);
  expect(await sumsOf({ ...may, accountIds: [family.everyday, family.beatSavings] })).toMatchObject({ leftOut: 2 });
  expect(await sumsOf({ ...may, holders: ["beat"] })).toMatchObject({ in: { converted: "200.00" }, leftOut: 0 });
  // For the chart: the same payments, and the statement covers the month up to the 28th, a Thursday.
  expect(await sumsOf({ ...may, accountIds: [family.everyday] })).toMatchObject({
    months: [{ month: "2026-05", missing: [family.everyday] }],
    monthly: [
      { month: "2026-05", category: "family_transfer", holder: "anna", accountId: family.everyday, amount: "-200.00" },
      { month: "2026-05", category: null, amount: "-30.00" },
    ],
  });
});

it("shows more from where it stopped, also if an import added some above meanwhile", async () => {
  const many = Array.from({ length: 60 }, (_, index): [string, string, string] => [
    index < 30 ? "2025-03-03" : "2025-03-04",
    `Kiosk ${index}`,
    "-1.00",
  ]);
  await addPayments(family.everyday, "2025-03", many);
  const first = (await post("anna", { filters: { text: "kiosk" } })).body;
  expect(first.total).toBe(60);
  expect(first.payments).toHaveLength(50);
  await addPayments(family.beatSavings, "2025-04", [["2025-04-01", "Kiosk neu", "-1.00"]]);
  const { day, statementId, position } = first.payments[49] ?? {};
  const rest = (await post("anna", { filters: { text: "kiosk" }, after: { day, statementId, position } })).body;
  // All of them are in the sum, not only those shown.
  expect(first.sums?.out.converted).toBe("-60.00");
  expect(rest.sums).toBeNull();
  expect([...first.payments, ...rest.payments].map(({ text }) => text)).toEqual(many.map(([, text]) => text).reverse());
});

it("knows the years with payments, newest first, and tells no stranger", async () => {
  expect(await paymentYears("beat")).toEqual(["2026", "2025"]);
  expect(await paymentYears("nobody")).toEqual([]);
  expect(await commonCategories("nobody")).toEqual([]);
});

it.each([
  ["no filters", {}],
  ["an unknown filter", { filters: { bank: "x" } }],
  ["a long text", { filters: { text: "x".repeat(101) } }],
  ["an account that is no ID", { filters: { accountIds: ["x"] } }],
  ["a day that doesn't exist", { filters: { firstDay: "2026-02-30" } }],
  ["an unknown direction", { filters: { direction: "up" } }],
  ["half a place", { filters: {}, after: { day: "2026-11-02" } }],
])("refuses %s", async (_, body) => {
  expect((await post("anna", body)).status).toBe(400);
});

it("shows nothing to strangers and other sites", async () => {
  expect((await post(null, { filters: {} })).status).toBe(401);
  expect((await post("anna", { filters: {} }, "https://evil.example")).status).toBe(403);
  // The database's own lock.
  expect((await post("nobody", { filters: {} })).body).toMatchObject({
    total: 0,
    payments: [],
    sums: { both: { sums: [] } },
  });
});
