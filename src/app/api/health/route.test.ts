import { describe, expect, it } from "vitest";
import { version } from "../../../../package.json";
import { GET } from "./route";

describe("GET /api/health", () => {
  it("answers with the version and nothing else, not cached", async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true, version });
  });
});
