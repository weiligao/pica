import "server-only";
import { BlockList, isIPv4 } from "node:net";

/** Where Claude's connectors call from: https://platform.claude.com/docs/en/api/ip-addresses. */
const CONNECTORS = new BlockList();
CONNECTORS.addSubnet("160.79.104.0", 21);
CONNECTORS.addSubnet("153.61.216.0", 21);

/**
 * Whether a request comes from Claude, in production only. All of Claude's customers share these addresses, so this only
 * makes a stolen key harder to use; it never replaces the key.
 */
export function isFromClaude({ headers }: Pick<Request, "headers">): boolean {
  if (process.env.VERCEL_ENV !== "production") {
    return true;
  }
  // On Vercel, the platform sets this header, so its first address is the real one.
  const address = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return isIPv4(address) && CONNECTORS.check(address);
}
