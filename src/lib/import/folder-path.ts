import { INBOX } from "./filing";

export const MAX_PATH_LENGTH = 400;

/** What OneDrive allows in no name. */
const FORBIDDEN = /["*:<>?|\p{Cc}]/u;

/**
 * The path of the family's folder for finances, from the top of its OneDrive, as somebody may type it: with slashes at
 * the ends, or down to the inbox in it. Null if it can't be one.
 */
export function cleanPath(typed: string): string | null {
  const names = typed
    .split(/[\\/]/)
    .map((name) => name.trim())
    .filter((name) => name !== "");
  if (names.at(-1)?.toLowerCase() === INBOX.toLowerCase()) {
    names.pop();
  }
  const path = names.join("/");
  const isPath = path !== "" && path.length <= MAX_PATH_LENGTH && !FORBIDDEN.test(path);
  return isPath && !names.some((name) => name === "." || name === "..") ? path : null;
}

export const inboxIn = (folder: string) => `${folder}/${INBOX}`;
