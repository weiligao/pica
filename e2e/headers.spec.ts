import { expect, test } from "./fixtures";

test("every answer limits where forms submit and keeps search engines out", async ({ request }) => {
  for (const path of ["/", "/legal", "/api/health", "/gibt-es-nicht"]) {
    const headers = (await request.get(path)).headers();
    expect((headers["content-security-policy"] ?? "").split("; "), path).toContain("form-action 'self'");
    expect(headers["x-robots-tag"], path).toBe("noindex, nofollow");
  }
});
