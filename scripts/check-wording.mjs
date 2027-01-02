// Checks the writing rule in AGENTS.md that a pattern can catch: English is American English, so British spellings
// fail in every text file git doesn't ignore.
// Usage: node scripts/check-wording.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

// Written by others or frozen: the changelog, the Contributor Covenant, applied migrations,
// saved third-party data and lockfiles. This file names the spellings it rejects.
const SKIP = [
  /^CHANGELOG\.md$/,
  /^CODE_OF_CONDUCT\.md$/,
  /^drizzle\//,
  /fixtures/,
  /package-lock\.json$/,
  /\.(png|ico|svg|woff2?)$/,
  /^scripts\/check-wording\.mjs$/,
];

// British spelling → American spelling. Whole words, any case; endings are listed where they
// differ. Not "labelled" inside "aria-labelledby", which is HTML.
const BRITISH = {
  licence: "license",
  licences: "licenses",
  colour: "color",
  colours: "colors",
  coloured: "colored",
  metre: "meter",
  metres: "meters",
  kilometre: "kilometer",
  kilometres: "kilometers",
  centre: "center",
  behaviour: "behavior",
  favour: "favor",
  honour: "honor",
  neighbour: "neighbor",
  grey: "gray",
  labelled: "labeled",
  labelling: "labeling",
  cancelled: "canceled",
  cancelling: "canceling",
  travelled: "traveled",
  modelled: "modeled",
  catalogue: "catalog",
  dialogue: "dialog",
  programme: "program",
  judgement: "judgment",
  whilst: "while",
  artefact: "artifact",
};
// -ise/-isation verbs: anonymise, normalise, minimise, … (not "promise", "exercise", "precise").
const ISE =
  /\b(anonym|normal|minim|optim|summar|initial|serial|custom|prior|util|organ|recogn|real|final|standard|synchron|categor|author|visual|apolog|emphas|maxim|stabil|central|capital|special|general|local)is(e|es|ed|ing|ation|ations)\b/gi;

// New files count before `git add`, deleted ones no longer do, as in check-doc-paths.mjs.
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => file && existsSync(file) && !SKIP.some((pattern) => pattern.test(file)));

const problems = [];
const british = new RegExp(`\\b(${Object.keys(BRITISH).join("|")})\\b(?!by)`, "gi");

for (const file of files) {
  const text = readFileSync(file, "utf8");
  // Web addresses are as their sites wrote them.
  const englishLines = text.replace(/https?:\/\/[^\s"')>]+/g, "").split("\n");
  englishLines.forEach((line, i) => {
    for (const match of line.matchAll(british)) {
      problems.push(`${file}:${i + 1}: "${match[0]}" → "${BRITISH[match[0].toLowerCase()]}" (American English)`);
    }
    for (const match of line.matchAll(ISE)) {
      problems.push(`${file}:${i + 1}: "${match[0]}" → "-ize" (American English)`);
    }
  });
}

if (problems.length > 0) {
  // eslint-disable-next-line no-console -- a CLI reports on stderr
  console.error(`${problems.join("\n")}\n\n${problems.length} wording problem(s). See "Writing" in AGENTS.md.`);
  process.exit(1);
}
