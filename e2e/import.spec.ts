import { DOCUMENTS, statement } from "../scripts/sample-documents.mjs";
import { callServer, uploadDocument, useTool } from "./import-tools";
import { IMPORT_KEY } from "./import-key";
import { expect, test } from "./fixtures";

// Through the real connection and server. What becomes of each kind of document: src/app/api/import.test.ts.

test("a statement is imported, filed, and not read again", async ({ request }) => {
  // An account of its own, as the tests share a database.
  const digits = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const number = `CH00 0000 0000 0${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`;
  const file = { id: `file:///drive/${digits}`, name: "scan0001.pdf" };
  expect(await useTool(request, "check_inbox", { files: [file] })).toEqual({
    run: "import",
    read: 1,
    files: [],
  });

  const { status, ticket, url } = await useTool(request, "submit_reading", {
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
  const filed = await (await uploadDocument(request, ticket, statement({ number }))).json();
  expect(filed).toMatchObject({
    status: "filed",
    name: expect.stringMatching(/^2026-11-30 Musterbank Checking account /),
  });
  expect((await uploadDocument(request, ticket, statement({ number }))).status()).toBe(401);

  expect(await useTool(request, "check_inbox", { files: [file] })).toEqual({
    run: "import",
    read: 0,
    files: [{ id: file.id, ...filed }],
  });
  const moved = { file: { ...file, name: filed.name }, folder: filed.folder };
  expect(await useTool(request, "confirm_move", { moved: [moved] })).toEqual({ done: 1, others: [] });
});

test("a reading can come in a file together with its document", async ({ request }) => {
  const digits = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const number = `CH00 0000 0000 0${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`;
  const reading = {
    tool: "submit_reading",
    file: { id: `file:///drive/file-${digits}`, name: "scan0002.pdf" },
    ...{ bank: "Musterbank", account_numbers: [number], account_last_digits: null, account_type: "everyday" },
    ...{ currency: "CHF", holder_name: "Anna Muster", period_start: "2026-11-01", period_end: "2026-11-30" },
    ...{ opening_balance: "1000.00", total_before_rounding: null, closing_balance: "4404.90" },
    payments: [
      { date: "2026-11-05", amount: "5250.50", text: "Salary Example Ltd", payee: null, category: "income" },
      { date: "2026-11-12", amount: "-1800.00", text: "Rent Sample Street", payee: null, category: null },
      { date: "2026-11-20", amount: "-45.60", text: "Corner Shop", payee: "Corner Shop", category: null },
    ],
  };
  const { url, ticket } = await useTool(request, "send_files", {});
  expect(url).toMatch(/\/api\/import\/files$/);
  const response = await request.post("/api/import/files", {
    headers: { authorization: `Bearer ${ticket}` },
    multipart: {
      reading: { name: "reading.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(reading)) },
      pdf: { name: "original.pdf", mimeType: "application/pdf", buffer: statement({ number }) },
    },
  });
  expect(await response.json()).toMatchObject({ status: "filed" });
});

test("without the key or a ticket there is no answer", async ({ request }) => {
  for (const method of ["initialize", "tools/list"]) {
    const response = await callServer(request, method, {}, `${IMPORT_KEY}x`);
    expect(response.status()).toBe(401);
    expect(await response.text()).toBe("");
  }
  expect((await request.get("/api/mcp/import")).status()).toBe(401);
  // The key itself isn't a ticket.
  expect((await uploadDocument(request, IMPORT_KEY, DOCUMENTS["good.pdf"])).status()).toBe(401);
  expect((await request.post("/api/import/upload")).status()).toBe(401);
});
