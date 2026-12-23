// Connects to the Twiggy MCP server with the official MCP client library
// (the same one Claude Desktop and MCP Inspector use) and makes a few calls.
// Run: npm run mcp-client -- https://twiggy-genie-phi-two.vercel.app
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");

async function main() {
  // 1. Get a fresh test user's token (the same endpoint the hidden tests use).
  const res = await fetch(`${base}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ diet: "jain", allergens: ["peanut"], city: "Chennai", budget: 400 }),
  });
  const { token } = await res.json();

  // 2. Connect over Streamable HTTP with the token as a Bearer header.
  const client = new Client({ name: "twiggy-check", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  }));

  // 3. List tools, then search. The client checks each result against the tool's output schema.
  const { tools } = await client.listTools();
  console.log("tools:", tools.map((t) => t.name).join(", "));
  const search = await client.callTool({ name: "search_restaurants", arguments: { max_price: 250 } });
  const found = search.structuredContent as { restaurants?: { name: string }[] };
  console.log("search ok:", !search.isError, "restaurants:", found.restaurants?.map((r) => r.name).join(", "));
  const cart = await client.callTool({ name: "view_cart", arguments: {} });
  console.log("view_cart ok:", !cart.isError);
  await client.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
