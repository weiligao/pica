import { createMcpHandler } from "mcp-handler";
import { isUnderImportLimit } from "@/server/auth/rate-limit";
import { currentDryRun } from "@/server/import/dry-run";
import { isFromClaude } from "@/server/import/claude-addresses";
import { hasConnectionKey } from "@/server/import/key";
import { registerTools, SERVER_INSTRUCTIONS } from "@/server/import/tools";
import { version } from "../../../../../package.json";

export const maxDuration = 30;

const handler = createMcpHandler(registerTools, {
  serverInfo: { name: "pica-import", version },
  instructions: SERVER_INSTRUCTIONS,
  // The tools only change with a deployment. The SDK announces change notifications by default, and clients then hold
  // a stream open for them until maxDuration cuts it off, over and over (seen in production on another app).
  capabilities: { tools: { listChanged: false } },
});

/** The MCP endpoint (Streamable HTTP, stateless) for imports, only from Claude and with the connection key. */
async function guarded(request: Request): Promise<Response> {
  if (!isFromClaude(request)) {
    return new Response("Only Claude's connectors may call this address.", { status: 403 });
  }
  if (!hasConnectionKey(request)) {
    return new Response(null, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  return (await isUnderImportLimit((await currentDryRun()) !== null))
    ? handler(request)
    : new Response(null, { status: 429 });
}

export { guarded as DELETE, guarded as GET, guarded as POST };
