export const MAX_WEBSITE_LENGTH = 500;

/**
 * The address of a website as somebody typed it, in full. Null if it can't be a link to sign in with: only `https`, and
 * no name before an "@", which can make another site look like the bank's.
 */
export function websiteFrom(typed: string): string | null {
  const text = typed.trim();
  const address = /^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  const url = URL.canParse(address) ? new URL(address) : null;
  const isFine =
    url?.protocol === "https:" &&
    url.username === "" &&
    url.password === "" &&
    url.hostname.includes(".") &&
    url.href.length <= MAX_WEBSITE_LENGTH;
  return isFine ? url.href : null;
}
