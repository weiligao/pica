import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { runLockedIn } from "./locked-in";

const folder = realpathSync(mkdtempSync(join(tmpdir(), "pica-locked-in-")));
const server = createServer((_, response) => response.end("reached"));

beforeAll(() => new Promise<void>((done) => server.listen(0, "127.0.0.1", done)));
afterAll(() => {
  server.close();
  rmSync(folder, { recursive: true });
});

function run(code: string, readable: string[] = [], input = "") {
  const script = join(folder, "script.mjs");
  writeFileSync(script, code);
  return runLockedIn(script, readable, Buffer.from(input));
}

it("gives the script its input and returns what it writes", async () => {
  expect(await run("process.stdin.pipe(process.stdout);", [], "made up")).toBe("made up");
});

it("keeps keys, files, the network and other programs from the script", async () => {
  vi.stubEnv("APP_DATABASE_URL", "postgres://made-up");
  writeFileSync(join(folder, "other.txt"), "other");
  writeFileSync(join(folder, "allowed.txt"), "allowed");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  expect(await (await fetch(url)).text()).toBe("reached");

  const attempts = {
    environment: "Object.keys(process.env).filter((name) => !name.startsWith('__CF')).join()",
    allowed: `fs.readFileSync(${JSON.stringify(join(folder, "allowed.txt"))}, "utf8")`,
    other: `fs.readFileSync(${JSON.stringify(join(folder, "other.txt"))}, "utf8")`,
    write: `fs.writeFileSync(${JSON.stringify(join(folder, "new.txt"))}, "")`,
    network: `await (await fetch(${JSON.stringify(url)})).text()`,
    program: "childProcess.execFileSync(process.execPath, ['--version'])",
    worker: "new threads.Worker('', { eval: true })",
    code: "new Function('return 1')()",
  };
  const script = `
    import fs from "node:fs";
    import childProcess from "node:child_process";
    import threads from "node:worker_threads";
    const result = {};
    ${Object.entries(attempts)
      .map(([name, code]) => `try { result.${name} = ${code}; } catch { result.${name} = "refused"; }`)
      .join("\n")}
    process.stdout.write(JSON.stringify(result));`;
  expect(JSON.parse(await run(script, [join(folder, "allowed.txt")]))).toEqual({
    environment: "",
    allowed: "allowed",
    other: "refused",
    write: "refused",
    network: "refused",
    program: "refused",
    worker: "refused",
    code: "refused",
  });
});

it("stops a script that writes without end", async () => {
  const output = await run("const text = 'x'.repeat(1e6); (function more() { process.stdout.write(text, more); })();");
  expect(output.length).toBeLessThanOrEqual(16 * 1024 * 1024);
});
