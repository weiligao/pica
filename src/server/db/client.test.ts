import { Pool } from "pg";
import { afterEach, expect, it, vi } from "vitest";
import { withDb } from "./client";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("says when there is no address, and connects once there is one", async () => {
  vi.stubEnv("DATABASE_URL", "");
  await expect(withDb(() => Promise.resolve())).rejects.toThrow("DATABASE_URL is not set");
  // No connection is opened until a query runs.
  vi.stubEnv("DATABASE_URL", "postgres://localhost:1/none");
  await expect(withDb(() => Promise.resolve("ok"))).resolves.toBe("ok");
});

it("logs an idle connection that fails instead of ending the process", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("DATABASE_URL", "postgres://localhost:1/none");
  const pool = await withDb((db) => Promise.resolve((db as unknown as { $client: Pool }).$client));
  expect(pool).toBeInstanceOf(Pool);
  expect(() => pool.emit("error", new Error("terminating connection"), undefined as never)).not.toThrow();
  expect(log).toHaveBeenCalledWith("Idle database connection failed: terminating connection");
});
