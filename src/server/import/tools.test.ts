import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openTicket } from "./ticket";
import { registerTools, submitReading } from "./tools";

const READING = {
  bank: "Musterbank",
  account_last_digits: "1234",
  currency: "CHF",
  period_start: "2026-11-01",
  period_end: "2026-11-30",
  opening_balance: "100.00",
  closing_balance: "80.00",
  payments: [{ date: "2026-11-05", amount: "-20.00" }],
};
const answerOf = (reading: typeof READING) => JSON.parse(submitReading(reading).content[0]?.text ?? "null");

beforeEach(() => vi.stubEnv("IMPORT_KEY_HASH", "ab".repeat(32)));
afterEach(() => vi.unstubAllEnvs());

describe("submit_reading", () => {
  it("gives a ticket for a reading that adds up, with the amounts to find", () => {
    const { status, ticket } = answerOf(READING);
    expect(status).toBe("upload");
    expect(openTicket(ticket)).toEqual({
      name: "2026-11-30 Musterbank 1234 CHF.pdf",
      folder: "Statements/Musterbank",
      amounts: [BigInt(10000), BigInt(8000), BigInt(2000)],
    });
  });

  it("gives none for one that doesn't", () => {
    const answer = answerOf({ ...READING, closing_balance: "80.01" });
    expect(answer.status).toBe("read_again");
    expect(answer).not.toHaveProperty("ticket");
  });

  it("is the only tool", () => {
    const registerTool = vi.fn();
    registerTools({ registerTool } as unknown as Parameters<typeof registerTools>[0]);
    expect(registerTool.mock.calls.map(([name]) => name)).toEqual(["submit_reading"]);
    expect(registerTool.mock.calls[0]?.[2](READING)).toHaveProperty("content");
  });
});
