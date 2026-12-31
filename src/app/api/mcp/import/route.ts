import { createMcpHandler } from "mcp-handler";
import { hasConnectionKey } from "@/server/import/key";
import { registerTools, SERVER_INSTRUCTIONS } from "@/server/import/tools";
import { version } from "../../../../../package.json";

export const maxDuration = 30;

const handler = createMcpHandler(registerTools, {
  serverInfo: { name: "pica-import", version },
  instructions: SERVER_INSTRUCTIONS,
  // The tools only change with a deployment. The SDK announces change notifications by default, and clients then hold
  // a stream open for them until maxDuration cuts it off, over and over (seen on UtoTouren).
  capabilities: { tools: { listChanged: false } },
});

/** The MCP endpoint (Streamable HTTP, stateless) for imports, only with the connection key. */
function guarded(request: Request): Response | Promise<Response> {
  return hasConnectionKey(request)
    ? handler(request)
    : new Response(null, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
}

export { guarded as DELETE, guarded as GET, guarded as POST };
