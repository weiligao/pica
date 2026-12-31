// Runs the npm checks CI runs before its build, one after another, and reports each one's
// exit code; it doesn't stop at the first failure, so one run shows everything to fix.
// The build and the browser tests (npm run build, npm run test:e2e) take longer and are
// only needed for some changes; CI runs them.
// Usage: npm run check
import { spawnSync } from "node:child_process";

/** [name, command]; an npm script unless a command is given. */
const CHECKS = [
  ["lint"],
  ["format:check"],
  ["typecheck"],
  ["lint:architecture"],
  ["lint:unused"],
  ["lint:md"],
  ["lint:paths"],
  ["lint:wording"],
  ["lint:mermaid"],
  ["lint:private"],
  ["test:coverage"],
];

const failed = [];
for (const [name, command] of CHECKS) {
  process.stdout.write(`\n> ${command ?? `npm run ${name}`}\n`);
  const { status } = command
    ? spawnSync(command, { shell: true, stdio: "inherit" })
    : spawnSync("npm", ["run", "--silent", name], { stdio: "inherit" });
  if (status !== 0) {
    failed.push(`${name} (exit ${status})`);
  }
}

process.stdout.write(`\n${CHECKS.length - failed.length} of ${CHECKS.length} checks passed.\n`);
if (failed.length > 0) {
  process.stdout.write(`Failed: ${failed.join(", ")}\n`);
  process.exit(1);
}
