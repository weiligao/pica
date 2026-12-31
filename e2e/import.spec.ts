import type { APIRequestContext } from "@playwright/test";
import { DOCUMENTS } from "../scripts/sample-documents.mjs";
import { IMPORT_KEY } from "./import-key";
import { expect, test } from "./fixtures";

const READING = {
  bank: "Musterbank",
  account_last_digits: "1234",
  currency: "CHF",
  period_start: "2026-11-01",
  period_end: "2026-11-30",
  opening_balance: "1000.00",
  closing_balance: "4404.90",
  payments: [
    { date: "2026-11-05", amount: "5250.50" },
    { date: "2026-11-12", amount: "-1800.00" },
    { date: "2026-11-20", amount: "-45.60" },
  ],
};

const call = (request: APIRequestContext, method: string, params: object, key = IMPORT_KEY) =>
  request.post("/api/mcp/import", {
    headers: {
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      authorization: `Bearer ${key}`,
    },
    data: { jsonrpc: "2.0", id: 1, method, params },
  });

async function submit(request: APIRequestContext, reading: object) {
  const response = await call(request, "tools/call", { name: "submit_reading", arguments: reading });
  const body = await response.text();
  // JSON, or one server-sent event with it.
  const data = body.startsWith("{") ? body : (/^data: (.*)$/m.exec(body)?.[1] ?? "");
  return JSON.parse(JSON.parse(data).result.content[0].text);
}

const upload = (request: APIRequestContext, ticket: string, document: keyof typeof DOCUMENTS) =>
  request.post("/api/import/upload", {
    headers: { authorization: `Bearer ${ticket}`, "content-type": "application/pdf" },
    data: DOCUMENTS[document],
  });

test("a statement that adds up gets its name and folder", async ({ request }) => {
  const { status, ticket, url } = await submit(request, READING);
  expect(status).toBe("upload");
  expect(url).toMatch(/\/api\/import\/upload$/);
  const response = await upload(request, ticket, "good.pdf");
  expect(await response.json()).toEqual({
    status: "accepted",
    name: "2026-11-30 Musterbank 1234 CHF.pdf",
    folder: "Statements/Musterbank",
    sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
  });
});

test("a reading that doesn't add up gets no ticket", async ({ request }) => {
  expect(await submit(request, { ...READING, closing_balance: "4904.90" })).toEqual({
    status: "read_again",
    problems: ["The opening balance and the payments don't add up to the closing balance."],
  });
});

test("a reading adjusted so that it adds up is noticed in the document", async ({ request }) => {
  const { ticket } = await submit(request, READING);
  expect(await (await upload(request, ticket, "does-not-add-up.pdf")).json()).toEqual({
    status: "read_again",
    problems: ["1 of the amounts aren't printed in the document."],
  });
});

test("what can't be read goes to the pending folder", async ({ request }) => {
  const { ticket } = await submit(request, READING);
  for (const [document, reason] of [
    ["scan.pdf", "no text"],
    ["locked.pdf", "password"],
    ["broken.pdf", "can't be opened"],
  ] as const) {
    expect(await (await upload(request, ticket, document)).json(), document).toEqual({
      status: "pending",
      folder: "Inbox/Pending",
      reason: expect.stringContaining(reason),
    });
  }
});

test("without the key or a ticket there is no answer", async ({ request }) => {
  for (const method of ["initialize", "tools/list"]) {
    const response = await call(request, method, {}, `${IMPORT_KEY}x`);
    expect(response.status()).toBe(401);
    expect(await response.text()).toBe("");
  }
  expect((await request.get("/api/mcp/import")).status()).toBe(401);
  // The key itself isn't a ticket.
  expect((await upload(request, IMPORT_KEY, "good.pdf")).status()).toBe(401);
  expect((await request.post("/api/import/upload")).status()).toBe(401);
});
