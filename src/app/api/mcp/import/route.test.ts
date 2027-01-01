import { expect, it, vi } from "vitest";
import { POST } from "./route";

// No key, so that a request that gets past the addresses ends with 401, before the database is asked.
const statusFrom = async (address: string | null) =>
  (
    await POST(
      new Request("https://pica.example/api/mcp/import", {
        method: "POST",
        headers: address === null ? {} : { "x-forwarded-for": address },
      }),
    )
  ).status;

it.each([
  ["160.79.104.0", 401],
  ["160.79.111.255", 401],
  ["153.61.216.1, 10.0.0.1", 401],
  ["160.79.112.0", 403],
  ["153.61.215.255", 403],
  ["203.0.113.7, 160.79.104.1", 403],
  ["2001:db8::1", 403],
  ["unknown", 403],
  [null, 403],
])("in production, answers %s with %i", async (address, status) => {
  vi.stubEnv("VERCEL_ENV", "production");
  expect(await statusFrom(address)).toBe(status);
});

it("takes any address elsewhere, for previews and local tests", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(await statusFrom("203.0.113.7")).toBe(401);
});
