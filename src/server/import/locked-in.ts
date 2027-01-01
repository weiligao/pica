import "server-only";
import { spawn } from "node:child_process";

const SECONDS = 30;
const MEMORY_MB = 512;
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;

/**
 * Runs a script in a Node process of its own and returns what it wrote, also if it was stopped for taking too long or
 * writing too much. It gets no environment variables, so no keys, and may only read itself and `readable`: no other
 * files, no writing, no network, no other programs, and no code made from text.
 *
 * Node's permissions are a second lock, not a sandbox: they stop JavaScript, not a flaw in Node itself.
 */
export function runLockedIn(script: string, readable: string[], input: Uint8Array): Promise<string> {
  const { LD_LIBRARY_PATH } = process.env;
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--permission",
        ...[script, ...readable].map((path) => `--allow-fs-read=${path}`),
        "--disallow-code-generation-from-strings",
        `--max-old-space-size=${MEMORY_MB}`,
        script,
      ],
      {
        // Where Node finds its own libraries, in case the hosting needs it.
        env: (LD_LIBRARY_PATH ? { LD_LIBRARY_PATH } : {}) as NodeJS.ProcessEnv,
        // Errors can quote the input, and nothing of it may reach the logs.
        stdio: ["pipe", "pipe", "ignore"],
        timeout: SECONDS * 1000,
        killSignal: "SIGKILL",
      },
    );
    const chunks: Buffer[] = [];
    let size = 0;
    child.stdout.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_OUTPUT_BYTES) {
        child.kill("SIGKILL");
      } else {
        chunks.push(chunk);
      }
    });
    // It may end before it has read everything.
    child.stdin.on("error", () => {});
    child.on("error", reject);
    child.on("close", () => resolve(Buffer.concat(chunks).toString("utf8")));
    child.stdin.end(input);
  });
}
