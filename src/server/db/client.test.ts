import { Pool } from "pg";
import { afterEach, expect, it, vi } from "vitest";
import { withDb } from "./client";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("says when there is no address, and connects once there is one", async () => {
  vi.stubEnv("APP_DATABASE_URL", "");
  await expect(withDb(() => Promise.resolve())).rejects.toThrow("APP_DATABASE_URL is not set");
  // No connection is opened until a query runs.
  vi.stubEnv("APP_DATABASE_URL", "postgres://localhost:1/none");
  await expect(withDb(() => Promise.resolve("ok"))).resolves.toBe("ok");
});

it("connects in production only as the user with few rights", async () => {
  vi.resetModules();
  const { withDb: withNewDb } = await import("./client");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("APP_DATABASE_URL", "postgres://owner:made-up@localhost:1/none");
  const message = await withNewDb(() => Promise.resolve("connected")).catch((error: Error) => error.message);
  expect(message).toBe("APP_DATABASE_URL must sign in as pica_web");
  vi.stubEnv("APP_DATABASE_URL", "postgres://pica_web:made-up@localhost:1/none");
  await expect(withNewDb(() => Promise.resolve("connected"))).resolves.toBe("connected");
});

it("logs an idle connection that fails instead of ending the process", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("APP_DATABASE_URL", "postgres://localhost:1/none");
  const pool = await withDb((db) => Promise.resolve((db as unknown as { $client: Pool }).$client));
  expect(pool).toBeInstanceOf(Pool);
  expect(() => pool.emit("error", new Error("terminating connection"), undefined as never)).not.toThrow();
  expect(log).toHaveBeenCalledWith("Idle database connection failed: terminating connection");
});
