/**
 * `npm run dev:sample [command]`: the dev server (or another command) on an empty in-memory database. Nothing to set up,
 * no secrets; the data is gone when it stops. The setup code for the first person is "setup".
 */
import { spawn } from "node:child_process";
import { serveLocalDb } from "./local-db";

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main() {
  const url = await serveLocalDb(Number(process.env.LOCAL_DB_PORT ?? 54329));
  // The react-server condition is only for this script (server-only imports); Next sets its own.
  const { NODE_OPTIONS: _, ...env } = process.env;
  const [command = "next", ...args] = process.argv.length > 2 ? process.argv.slice(2) : ["next", "dev"];
  const child = spawn("npx", [command, ...args], {
    stdio: "inherit",
    env: { SETUP_CODE: "setup", ...env, DATABASE_URL: url, DATABASE_CONNECTIONS: "1" },
  });
  child.on("exit", (code) => process.exit(code ?? 0));
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => child.kill(signal));
  }
}

void main();
