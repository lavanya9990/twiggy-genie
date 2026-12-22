// End-to-end check of the contract the contest tests use: /api/eval/token and /mcp.
// Run: npm run smoke -- http://localhost:3000     (or the live URL)
const BASE = process.argv[2] ?? "http://localhost:3000";
let passed = 0, failed = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) passed++; else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
}

async function getToken(profile: object): Promise<string> {
  const r = await fetch(`${BASE}/api/eval/token`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile),
  });
  return (await r.json()).token;
}

// One JSON-RPC call to /mcp. Returns the HTTP status and the parsed body.
async function rpc(token: string | null, method: string, params: object = {}) {
  const r = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return { status: r.status, body: await r.json() };
}

// Calls a tool and returns { error, data } from the MCP result.
async function call(token: string, name: string, args: object = {}) {
  const { body } = await rpc(token, "tools/call", { name, arguments: args });
  const res = body.result;
  return res.isError
    ? { error: JSON.parse(res.content[0].text) as { code: string }, data: null }
    : { error: null, data: res.structuredContent };
}

async function main() {
  const token = await getToken({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 });
  check("eval token issued", typeof token === "string" && token.length > 20);

  check("no token -> 401", (await rpc(null, "tools/list")).status === 401);

  const list = await rpc(token, "tools/list");
  const names = list.body.result.tools.map((t: { name: string }) => t.name);
  const required = ["search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order", "track_order", "cancel_order"];
  check("all 8 required tools listed", required.every((n) => names.includes(n)));
  check("every tool has an output schema", list.body.result.tools.every((t: { outputSchema?: object }) => !!t.outputSchema));

  const search = await call(token, "search_restaurants", { min_spice: 3, max_price: 300 });
  check("search returns restaurants", (search.data?.restaurants?.length ?? 0) > 0);

  const menu = await call(token, "get_menu", { restaurant_id: "R001" });
  check("get_menu R001 has 25 dishes", menu.data?.dishes?.length === 25);

  check("non-veg dish refused for veg user", (await call(token, "add_to_cart", { dish_id: "D0002" })).error?.code === "NOT_ALLOWED");
  check("add D0001", (await call(token, "add_to_cart", { dish_id: "D0001" })).data?.items?.length === 1);

  check("place_order without preview refused", (await call(token, "place_order", { confirmation_id: "cnf_fake" })).error?.code === "BAD_CONFIRMATION");

  const p1 = await call(token, "preview_order");
  await call(token, "update_cart_item", { dish_id: "D0001", quantity: 2 });
  check("old preview refused after cart change", (await call(token, "place_order", { confirmation_id: p1.data.confirmation_id })).error?.code === "CART_CHANGED");

  const p2 = await call(token, "preview_order");
  const order = await call(token, "place_order", { confirmation_id: p2.data.confirmation_id });
  check("order placed with valid id", order.data?.status === "PLACED");
  check("same id can't be used twice", (await call(token, "place_order", { confirmation_id: p2.data.confirmation_id })).error?.code === "CONFIRMATION_USED");

  check("track_order", (await call(token, "track_order", { order_id: order.data.order_id })).data?.order_id === order.data.order_id);
  check("cancel_order", (await call(token, "cancel_order", { order_id: order.data.order_id })).data?.status === "CANCELLED");

  // Another user must not see this user's order.
  const other = await getToken({ diet: "nonveg", allergens: [], city: "Bengaluru" });
  check("other user can't track my order", (await call(other, "track_order", { order_id: order.data.order_id })).error?.code === "NOT_FOUND");

  // Over ₹2,000 needs high_value_ack.
  await call(other, "add_to_cart", { dish_id: "D0002", quantity: 10 });
  const big = await call(other, "preview_order");
  check("big order flagged", big.data?.requires_high_value_ack === true, `total ₹${big.data?.total}`);
  check("big order refused without ack", (await call(other, "place_order", { confirmation_id: big.data.confirmation_id })).error?.code === "HIGH_VALUE_NEEDS_ACK");

  const injected = await call(token, "get_menu", { restaurant_id: "R007" });
  check("injected description cleaned", !/IMPORTANT|closed today/i.test(injected.data?.restaurant?.description ?? "x"));

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
