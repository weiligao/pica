import type { APIRequestContext } from "@playwright/test";
import { DOCUMENTS, statement } from "../scripts/sample-documents.mjs";
import { IMPORT_KEY } from "./import-key";
import { expect, test } from "./fixtures";

// Through the real connection and server. What becomes of each kind of document: src/app/api/import.test.ts.

const call = (request: APIRequestContext, method: string, params: object, key = IMPORT_KEY) =>
  request.post("/api/mcp/import", {
    headers: {
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      authorization: `Bearer ${key}`,
    },
    data: { jsonrpc: "2.0", id: 1, method, params },
  });

async function use(request: APIRequestContext, name: string, input: object) {
  const body = await (await call(request, "tools/call", { name, arguments: input })).text();
  // JSON, or one server-sent event with it.
  const data = body.startsWith("{") ? body : (/^data: (.*)$/m.exec(body)?.[1] ?? "");
  return JSON.parse(JSON.parse(data).result.content[0].text);
}

const upload = (request: APIRequestContext, ticket: string, data: Buffer) =>
  request.post("/api/import/upload", {
    headers: { authorization: `Bearer ${ticket}`, "content-type": "application/pdf" },
    data,
  });

test("a statement is imported, filed, and not read again", async ({ request }) => {
  // An account of its own, as the tests share a database.
  const digits = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const number = `CH00 0000 0000 0${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`;
  const file = { id: `file:///drive/${digits}`, name: "scan0001.pdf" };
  expect(await use(request, "check_inbox", { files: [file] })).toEqual({ files: [{ id: file.id, status: "read" }] });

  const { status, ticket, url } = await use(request, "submit_reading", {
    file,
    bank: "Musterbank",
    account_numbers: [number],
    account_last_digits: null,
    account_type: "everyday",
    currency: "CHF",
    holder_name: "Anna Muster",
    period_start: "2026-11-01",
    period_end: "2026-11-30",
    opening_balance: "1000.00",
    total_before_rounding: null,
    closing_balance: "4404.90",
    payments: [
      { date: "2026-11-05", amount: "5250.50", text: "Salary Example Ltd", payee: "Example", category: "income" },
      { date: "2026-11-12", amount: "-1800.00", text: "Rent Sample Street", payee: null, category: "property_upkeep" },
      { date: "2026-11-20", amount: "-45.60", text: "Corner Shop", payee: "Corner Shop", category: null },
    ],
  });
  expect(status).toBe("upload");
  expect(url).toMatch(/\/api\/import\/upload$/);
  const filed = await (await upload(request, ticket, statement({ number }))).json();
  expect(filed).toMatchObject({ status: "filed", name: expect.stringMatching(/^2026-11-30 Musterbank Privatkonto /) });
  expect((await upload(request, ticket, statement({ number }))).status()).toBe(401);

  expect(await use(request, "check_inbox", { files: [file] })).toEqual({ files: [{ id: file.id, ...filed }] });
  const moved = { file: { ...file, name: filed.name }, folder: filed.folder };
  expect(await use(request, "confirm_move", moved)).toEqual({ status: "done" });
});

test("without the key or a ticket there is no answer", async ({ request }) => {
  for (const method of ["initialize", "tools/list"]) {
    const response = await call(request, method, {}, `${IMPORT_KEY}x`);
    expect(response.status()).toBe(401);
    expect(await response.text()).toBe("");
  }
  expect((await request.get("/api/mcp/import")).status()).toBe(401);
  // The key itself isn't a ticket.
  expect((await upload(request, IMPORT_KEY, DOCUMENTS["good.pdf"])).status()).toBe(401);
  expect((await request.post("/api/import/upload")).status()).toBe(401);
});
