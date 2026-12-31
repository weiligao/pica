import { createHash } from "node:crypto";

/** A made-up connection key for the tests' server. */
export const IMPORT_KEY = `pica_2999-12-31_${"test".repeat(11).slice(1)}`;
export const IMPORT_KEY_HASH = createHash("sha256").update(IMPORT_KEY).digest("hex");
