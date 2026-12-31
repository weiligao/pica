import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasConnectionKey } from "./key";

const KEY = `pica_2027-03-31_${"a".repeat(43)}`;
const NOW = new Date("2027-01-01T12:00:00Z");
const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const request = (authorization?: string) =>
  new Request("https://pica.example/", { headers: authorization ? { authorization } : {} });

beforeEach(() => vi.stubEnv("IMPORT_KEY_HASH", hash(KEY)));
afterEach(() => vi.unstubAllEnvs());

describe("hasConnectionKey", () => {
  it("accepts the key until the end of its last day", () => {
    expect(hasConnectionKey(request(`Bearer ${KEY}`), NOW)).toBe(true);
    expect(hasConnectionKey(request(`Bearer ${KEY}`), new Date("2027-03-31T23:59:59Z"))).toBe(true);
    expect(hasConnectionKey(request(`Bearer ${KEY}`), new Date("2027-04-01T00:00:00Z"))).toBe(false);
  });

  it("refuses a key whose last day was changed", () => {
    expect(hasConnectionKey(request(`Bearer ${KEY.replace("2027", "2037")}`), NOW)).toBe(false);
  });

  it.each([undefined, KEY, "Bearer ", "Bearer wrong", `Basic ${KEY}`])("refuses %j", (authorization) => {
    expect(hasConnectionKey(request(authorization), NOW)).toBe(false);
  });

  it("refuses everything while no key is set, also the hash of nothing", () => {
    vi.stubEnv("IMPORT_KEY_HASH", "");
    expect(hasConnectionKey(request(`Bearer ${KEY}`), NOW)).toBe(false);
    vi.stubEnv("IMPORT_KEY_HASH", hash(""));
    expect(hasConnectionKey(request(), NOW)).toBe(false);
  });
});
