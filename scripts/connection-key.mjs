// Makes a connection key for the import: the key goes into Claude, its hash into Vercel (docs/ARCHITECTURE.md, "Import").
// Usage: npm run connection-key [days it is valid, default 90]
import { createHash, randomBytes } from "node:crypto";

const days = Number(process.argv[2] ?? 90);
if (!Number.isInteger(days) || days < 1 || days > 365) {
  process.stderr.write("The number of days must be from 1 to 365.\n");
  process.exit(1);
}
const lastDay = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const key = `pica_${lastDay}_${randomBytes(32).toString("base64url")}`;
const hash = createHash("sha256").update(key).digest("hex");

process.stdout.write(`Key, for Claude only (valid until ${lastDay}, not shown again):\n${key}\n\n`);
process.stdout.write(`Hash, for Vercel as IMPORT_KEY_HASH:\n${hash}\n`);
