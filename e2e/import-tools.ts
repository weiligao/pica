import type { APIRequestContext } from "@playwright/test";
import { IMPORT_KEY } from "./import-key";

/** Pica's connection to Claude, through the real server. */
export const callServer = (request: APIRequestContext, method: string, params: object, key = IMPORT_KEY) =>
  request.post("/api/mcp/import", {
    headers: {
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      authorization: `Bearer ${key}`,
    },
    data: { jsonrpc: "2.0", id: 1, method, params },
  });

export async function useTool(request: APIRequestContext, name: string, input: object) {
  const body = await (await callServer(request, "tools/call", { name, arguments: { run: "import", ...input } })).text();
  // JSON, or one server-sent event with it.
  const data = body.startsWith("{") ? body : (/^data: (.*)$/m.exec(body)?.[1] ?? "");
  return JSON.parse(JSON.parse(data).result.content[0].text);
}

export const uploadDocument = (request: APIRequestContext, ticket: string, data: Buffer) =>
  request.post("/api/import/upload", {
    headers: { authorization: `Bearer ${ticket}`, "content-type": "application/pdf" },
    data,
  });
