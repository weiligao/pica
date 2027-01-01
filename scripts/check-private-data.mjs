// Fails when a file in the repository looks like real financial data: a document, a key, an account or card number.
// The repo is public, so only made-up examples belong here, and a number that passes its checksum is never one.
// Run with: npm run lint:private (part of CI and the pre-commit hook).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { pathToFileURL } from "node:url";

const FORBIDDEN =
  /^\.(xlsx?|xlsm|ods|csv|tsv|pdf|docx?|heic|jpe?g|png|webp|tiff?|zip|sqlite|db|dump|pfx|p12|pem|key|env|log|xml|mt940|camt)$/;
const ICONS = new Set(["public/icon-512.png", "src/app/apple-icon.png"]);
/** Only checksums and addresses of packages, which can look like anything. */
const SKIP_CONTENT = new Set(["package-lock.json", ".github/workflows/actions.lock"]);
/** Drizzle writes when each migration was made. One in ten of these 13 digits has a card number's checksum. */
const JOURNAL = "drizzle/meta/_journal.json";
const TIMESTAMP = /"when": \d{13}(?=,?$)/gm;

const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}\b/g;
const CARD = /\b(?:\d[ -]?){12,18}\d\b/g;
const IBAN_LENGTHS = {
  AT: 20,
  BE: 16,
  CH: 21,
  DE: 22,
  ES: 24,
  FR: 27,
  GB: 22,
  IE: 22,
  IT: 27,
  LI: 21,
  LT: 20,
  LU: 20,
  NL: 18,
};

function isIban(match) {
  const text = match.replaceAll(" ", "");
  const length = IBAN_LENGTHS[text.slice(0, 2)] ?? text.length;
  if (text.length < length) {
    return false;
  }
  const iban = text.slice(0, length);
  const digits = [...iban.slice(4), ...iban.slice(0, 4)].map((char) => parseInt(char, 36)).join("");
  return BigInt(digits) % 97n === 1n;
}

function isCard(match) {
  const digits = [...match.replace(/\D/g, "")].map(Number).reverse();
  if (new Set(digits).size < 2) {
    return false;
  }
  const doubled = (digit) => (digit > 4 ? digit * 2 - 9 : digit * 2);
  return digits.reduce((sum, digit, i) => sum + (i % 2 === 0 ? digit : doubled(digit)), 0) % 10 === 0;
}

/** What is wrong with a file, never with the number itself: the output is public in CI. */
export function problems(file, content) {
  const found = [];
  const name = basename(file);
  if (name.startsWith(".env") || (FORBIDDEN.test(extname(name).toLowerCase()) && !ICONS.has(file))) {
    found.push(`${file}: this kind of file doesn't belong in the repository`);
  }
  if (SKIP_CONTENT.has(file)) {
    return found;
  }
  (file === JOURNAL ? content.replace(TIMESTAMP, "") : content)
    .replaceAll("\u00a0", " ")
    .split("\n")
    .forEach((line, i) => {
      if ((line.match(IBAN) ?? []).some(isIban)) {
        found.push(`${file}:${i + 1}: contains an IBAN`);
      }
      if ((line.match(CARD) ?? []).some(isCard)) {
        found.push(`${file}:${i + 1}: contains what looks like a card number`);
      }
    });
  return found;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  // New files count before `git add`, as in check-doc-paths.mjs.
  const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    encoding: "utf8",
  })
    .split("\0")
    .filter((file) => file && existsSync(file));
  const found = files.flatMap((file) => problems(file, readFileSync(file, "utf8")));
  if (found.length > 0) {
    // eslint-disable-next-line no-console -- a CLI reports on stderr
    console.error(`${found.join("\n")}\n\n${found.length} problem(s). Use made-up examples only (AGENTS.md, "Rules").`);
    process.exit(1);
  }
}
