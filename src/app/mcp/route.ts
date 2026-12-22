// The Twiggy MCP server (M3) at /mcp, using "Streamable HTTP".
// Every request must carry "Authorization: Bearer <token>". We look the token up,
// find the user, and build a small MCP server that acts only as that user.
// Stateless: no session is kept between requests, which suits serverless hosting.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { tools, runTool, type ToolName } from "@/lib/tools";
import { tokenFromRequest, userIdFromToken } from "@/lib/auth";

export const maxDuration = 60;

function buildServer(userId: number) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });
  for (const name of Object.keys(tools) as ToolName[]) {
    const t = tools[name];
    server.registerTool(name, {
      description: t.description,
      inputSchema: t.input,
      outputSchema: t.output,
    }, async (args: unknown) => {
      const r = await runTool(name, userId, args);
      if (!r.ok) {
        return { isError: true, content: [{ type: "text" as const, text: JSON.stringify(r.error) }] };
      }
      return {
        content: [{ type: "text" as const, text: JSON.stringify(r.result) }],
        structuredContent: r.result as Record<string, unknown>,
      };
    });
  }
  return server;
}

async function handle(req: Request): Promise<Response> {
  const userId = await userIdFromToken(tokenFromRequest(req));
  if (!userId) {
    return Response.json(
      { jsonrpc: "2.0", error: { code: -32001, message: "Missing or invalid bearer token. Get one from POST /api/eval/token or log in." }, id: null },
      { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="twiggy"' } },
    );
  }
  const server = buildServer(userId);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
    enableJsonResponse: true,      // plain JSON replies instead of an SSE stream
  });
  await server.connect(transport);
  return transport.handleRequest(req, { authInfo: { token: "redacted", clientId: String(userId), scopes: [] } });
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
