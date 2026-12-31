import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { issueTicket, openTicket } from "./ticket";

const EXPECTED = { name: "a.pdf", folder: "Statements/Musterbank", amounts: [BigInt(100), BigInt(250)] };
const NOW = 1_800_000_000_000;

beforeEach(() => vi.stubEnv("IMPORT_KEY_HASH", "ab".repeat(32)));
afterEach(() => vi.unstubAllEnvs());

describe("tickets", () => {
  it("carry what the check needs, for ten minutes", () => {
    const ticket = issueTicket(EXPECTED, NOW);
    expect(openTicket(ticket, NOW + 599_999)).toEqual(EXPECTED);
    expect(openTicket(ticket, NOW + 600_000)).toBeNull();
  });

  it("can't be changed or made up", () => {
    const [payload = "", mac] = issueTicket(EXPECTED, NOW).split(".");
    const changed = Buffer.from(Buffer.from(payload, "base64url").toString().replace("Statements", "Elsewhere"));
    expect(openTicket(`${changed.toString("base64url")}.${mac}`, NOW)).toBeNull();
    expect(openTicket(payload, NOW)).toBeNull();
    expect(openTicket("", NOW)).toBeNull();
  });

  it("end with the connection key", () => {
    const ticket = issueTicket(EXPECTED, NOW);
    vi.stubEnv("IMPORT_KEY_HASH", "cd".repeat(32));
    expect(openTicket(ticket, NOW)).toBeNull();
    vi.stubEnv("IMPORT_KEY_HASH", "");
    expect(() => openTicket(ticket, NOW)).toThrow("IMPORT_KEY_HASH is not set");
  });
});
