/**
 * `npm run dev:sample [command]`: the dev server (or another command) on an in-memory database with a made-up family.
 * Nothing to set up, no secrets; the data is gone when it stops. With `SAMPLE_FAMILY=none` the database is empty, and the
 * setup code for the first person is "setup".
 */
import { spawn } from "node:child_process";
import { serveLocalDb } from "./local-db";
import { SAMPLE_CODES } from "./sample-code";

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main() {
  const withFamily = process.env.SAMPLE_FAMILY !== "none";
  const url = await serveLocalDb(Number(process.env.LOCAL_DB_PORT ?? 54329), withFamily);
  if (withFamily) {
    process.stdout.write(
      `Sign in on /recover, as Anna with ${SAMPLE_CODES.anna} or as Beat with ${SAMPLE_CODES.beat}\n`,
    );
  }
  // The react-server condition is only for this script (server-only imports); Next sets its own.
  const { NODE_OPTIONS: _, ...env } = process.env;
  const [command = "next", ...args] = process.argv.length > 2 ? process.argv.slice(2) : ["next", "dev"];
  const child = spawn("npx", [command, ...args], {
    stdio: "inherit",
    env: { SETUP_CODE: "setup", ...env, APP_DATABASE_URL: url, DATABASE_CONNECTIONS: "1" },
  });
  child.on("exit", (code) => process.exit(code ?? 0));
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => child.kill(signal));
  }
}

void main();
