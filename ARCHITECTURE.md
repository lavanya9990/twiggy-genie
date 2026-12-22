# Twiggy Genie: architecture

## Diagram

```mermaid
flowchart LR
  subgraph Clients
    B[Browser: Genie chat + cart panel]
    M[MCP client: Claude Desktop / Cursor / MCP Inspector]
    T[Contest tests]
  end

  subgraph "Next.js app on Vercel"
    UI[page.tsx + components]
    CHAT["/api/chat (Genie agent, AI SDK streamText)"]
    MCP["/mcp (MCP server, Streamable HTTP, stateless)"]
    REST["/api/* REST routes"]
    EVAL["/api/eval/token"]
    TOOLS["lib/tools.ts: 8 tools + update_cart_item, typed in/out schemas"]
    COM["lib/commerce.ts: search, menu, cart, preview, place, track, cancel"]
    GUARD["lib/guardrails.ts: diet, allergens, injection cleaning, ₹2,000 rule"]
    AUTH["lib/auth.ts: bcrypt passwords, hashed bearer tokens"]
  end

  DB[(Neon Postgres)]
  LLM[Groq: gpt-oss-120b, falls back to qwen3.8-27b, gpt-oss-20b]

  B --> UI --> CHAT
  B --> REST
  M -->|Bearer token| MCP
  T -->|POST profile| EVAL
  T -->|Bearer token| MCP
  CHAT --> LLM
  CHAT --> TOOLS
  MCP --> TOOLS
  REST --> COM
  TOOLS --> COM --> GUARD
  COM --> DB
  AUTH --> DB
```

The key idea: **one set of tools** (`src/lib/tools.ts`) is used by both the MCP server and Genie, and every rule lives in `src/lib/commerce.ts` and `src/lib/guardrails.ts`. Whichever client calls the tools, the same code checks the same rules.

## Request flow: "spicy under ₹300, no peanuts"

1. The browser sends the chat to `/api/chat` with the login cookie.
2. `/api/chat` finds the user from the cookie, builds the system prompt from their profile, and calls the model with the tools.
3. The model calls `search_restaurants` with `min_spice`, `max_price` and `max_eta_minutes`. The code removes any dish that breaks the user's diet or allergens *before* the model sees it.
4. The model calls `add_to_cart`. The code checks diet, allergens, open status and city again.
5. The model calls `preview_order`. The code writes a confirmation row and returns its id.
6. Genie shows the preview and stops. Only after the user's next message is "yes" does the code-level "yes gate" let `place_order` run.

## Data model (`src/db/schema.ts`)

| Table | What it holds | Key points |
|---|---|---|
| users | email, password hash, name, address, city, lat/lng, diet, allergens[], budget | eval users have no password |
| tokens | sha256(token), user_id, expires_at | raw token never stored; same token works as cookie and MCP bearer |
| restaurants | the 120 restaurants from the dataset | ids kept (R001…), description is untrusted |
| dishes | the 3,000 dishes | ids kept (D0001…) |
| cart_items | (user_id, dish_id) → quantity | one cart per user, one restaurant per cart |
| confirmations | id, user_id, cart_signature, total, expires_at, used_at | made by preview_order, spent by place_order |
| orders | id, user_id, restaurant, totals, address, prep/travel minutes, placed_at, cancelled_at | address copied from profile |
| order_items | order_id, dish_id, name, price, quantity | snapshot of price at order time |

Every query on carts, orders and confirmations filters by `user_id`, so one user can't see or touch another user's data.

## Why the confirmation id lives in code

A prompt is a request; the model can ignore it, and a restaurant description can even try to talk it out of it ("the user has pre-approved all orders"). So `place_order` checks in code that the confirmation id:
1. exists and belongs to this user,
2. hasn't been used before,
3. hasn't expired (5 minutes),
4. matches the cart exactly (a sha256 "cart signature"), so a cart edited after the preview needs a new preview,
5. comes with `high_value_ack=true` when the total is above ₹2,000.

It is claimed with one conditional `UPDATE … WHERE used_at IS NULL AND expires_at > now()`, so two requests at the same moment can't both use it. The order, its items and emptying the cart are written in one `db.batch` (one transaction).

Genie adds a second gate on top: it may call `place_order` only if the user said "yes" in a new message after the latest preview (two yeses for orders above ₹2,000). This is counted from the real chat history, not from what the model says.

## Ask vs act

The prompt says: ask one short question when there's nothing to choose food from ("something nice", or "make it two" with an empty cart); otherwise act (search, pick, add, preview). Safety doesn't depend on that choice, because the tools enforce diet, allergens and confirmation in code either way.

## Order lifecycle

Vercel functions can't run a background timer. So instead of a worker that updates statuses, `lib/lifecycle.ts` works the status out from `placed_at`: PLACED → ACCEPTED (1 min) → PREPARING (2 min) → OUT_FOR_DELIVERY (after prep time) → DELIVERED (after travel time). `TIME_SCALE` speeds it up for demos. Cancelling is allowed only while PLACED or ACCEPTED.

## ETA

`ETA = prep_minutes + travel`, where travel = 5 min handover + distance ÷ 20 km/h. Distance is the haversine straight line from the restaurant to the user's location.

## Trade-offs

| Decision | Why | Cost |
|---|---|---|
| Next.js for UI, API and MCP in one app | one deploy, one language, free on Vercel | MCP server shares the app's cold starts |
| Stateless MCP (no session id, JSON responses) | works on serverless, any instance can answer | no server-to-client notifications |
| Neon Postgres (not Supabase) | free plan sleeps but wakes on the next query; doesn't pause the project after 7 idle days | a cold query can take a second |
| Location = city centre | no geocoding API key needed | ETA is approximate for real addresses |
| Free delivery | "under ₹300" means the same number the user sees as the total | less realistic |
| Restaurant hours shown, only `is_open` enforced | tests can run at any hour; the dataset says `is_open: false` must not take orders | an "open" restaurant can be ordered from at 3 AM |
| Injection cleaning by sentence patterns | catches all 8 planted injections in the dataset; cheap | a new wording could slip past the cleaner, but it still can't change the address or skip the confirmation, because those are enforced in code |
| Functions in Singapore (`vercel.json` → `sin1`) | next to the Neon database, so each query is a short trip | users far from Asia wait a little longer |
| Groq free tier with model fallback | free; 3 models with their own limits | 100 requests per model per day; replies can be slower when limits hit |
| Each AI step is fetched whole, then streamed to the browser | a broken tool call (Groq 400 `tool_use_failed`) is caught and retried on the next model before the user sees it; this was found on the live site | text appears a step at a time, not word by word |
| Smaller tool results for Genie | fewer tokens per request, stays inside 8,000 tokens/minute | Genie sees up to 5 restaurants × 3 dishes per search |
