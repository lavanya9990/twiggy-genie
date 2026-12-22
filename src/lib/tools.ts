// The Twiggy tools, defined ONCE. The MCP server (/mcp) and the Genie agent both
// use this list, so they can never behave differently.
// Each tool has: a name, a description for the AI, a typed input schema,
// a typed output schema, and run(), which calls the commerce code.
import { z } from "zod";
import * as commerce from "./commerce";

// ---- Output schemas (what each tool returns) ----

const dishOut = z.object({
  id: z.string(), name: z.string(), price: z.number(), veg_type: z.string(), jain_friendly: z.boolean(),
  spice_level: z.number(), allergens: z.array(z.string()), rating: z.number(), eta_minutes: z.number(),
  allowed_for_you: z.boolean(), blocked_reason: z.string().optional(),
});
const restaurantOut = z.object({
  id: z.string(), name: z.string(), city: z.string(), cuisine: z.string(), description: z.string(),
  rating: z.number(), is_open: z.boolean(), open_hours: z.string(), price_band: z.number(), distance_km: z.number(),
});
const cartItemOut = z.object({
  dish_id: z.string(), name: z.string(), price: z.number(), quantity: z.number(),
  line_total: z.number(), veg_type: z.string(), allergens: z.array(z.string()),
});
const cartOut = z.object({
  restaurant: z.object({ id: z.string(), name: z.string(), is_open: z.boolean() }).nullable(),
  items: z.array(cartItemOut), items_total: z.number(), delivery_fee: z.number(), total: z.number(),
  eta_minutes: z.number().nullable(), budget: z.number(), over_budget: z.boolean(),
});
const orderOut = z.object({
  order_id: z.string(),
  status: z.enum(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]),
  restaurant: z.object({ id: z.string(), name: z.string() }),
  items: z.array(z.object({ dish_id: z.string(), name: z.string(), price: z.number(), quantity: z.number() })),
  total: z.number(), deliver_to: z.string(), placed_at: z.string(), estimated_delivery_at: z.string(),
  timeline: z.array(z.object({ status: z.string(), at: z.string() })), can_cancel: z.boolean(),
});

const dishId = z.string().regex(/^D\d{4}$/).describe("Dish id, e.g. D0001");

export const tools = {
  search_restaurants: {
    description: "Search open restaurants in the user's city. Filters apply to dishes; dishes that break the user's diet or allergens are already removed. Returns up to 5 matching dishes per restaurant with delivery ETA (prep time + travel).",
    input: z.object({
      query: z.string().nullish().describe("Dish or restaurant words only, e.g. 'paneer', 'biryani', 'dosa'. Do NOT put diet or allergy words here (veg, jain, gluten free): those are applied automatically from the profile."),
      cuisine: z.string().nullish().describe("South Indian, Chinese, Street Food, Healthy, North Indian, Seafood, Biryani or Desserts"),
      veg_only: z.boolean().nullish(),
      max_price: z.number().nullish().describe("Max price of a single dish in rupees"),
      min_rating: z.number().nullish(),
      max_eta_minutes: z.number().nullish().describe("Max delivery time in minutes"),
      min_spice: z.number().int().min(1).max(5).nullish().describe("1 mild .. 5 very spicy"),
      max_spice: z.number().int().min(1).max(5).nullish(),
      include_closed: z.boolean().nullish(),
      limit: z.number().int().min(1).max(20).nullish(),
    }),
    output: z.object({
      city: z.string(), note: z.string(),
      restaurants: z.array(restaurantOut.extend({ eta_minutes: z.number(), matching_dishes: z.array(dishOut) })),
    }),
    run: (userId: number, a: commerce.SearchInput) => commerce.searchRestaurants(userId, a),
  },
  get_menu: {
    description: "Full menu of one restaurant. Each dish says allowed_for_you (diet and allergens checked) and its ETA.",
    input: z.object({ restaurant_id: z.string().regex(/^R\d{3}$/).describe("Restaurant id, e.g. R001") }),
    output: z.object({ restaurant: restaurantOut, dishes: z.array(dishOut) }),
    run: (userId: number, a: { restaurant_id: string }) => commerce.getMenu(userId, a.restaurant_id),
  },
  add_to_cart: {
    description: "Add a dish to the cart (adds to the existing quantity). Refused in code if it breaks the user's diet or allergens, or the restaurant is closed. A cart holds one restaurant; replace_cart=true empties it first (ask the user before doing that).",
    input: z.object({
      dish_id: dishId,
      quantity: z.number().int().min(1).max(50).default(1),
      replace_cart: z.boolean().default(false),
    }),
    output: cartOut,
    run: (userId: number, a: { dish_id: string; quantity?: number; replace_cart?: boolean }) =>
      commerce.addToCart(userId, a.dish_id, a.quantity ?? 1, a.replace_cart ?? false),
  },
  update_cart_item: {
    description: "Set a cart line to an exact quantity (e.g. 'make it two' -> 2). 0 removes the dish. Use with add_to_cart to swap a dish.",
    input: z.object({ dish_id: dishId, quantity: z.number().int().min(0).max(50) }),
    output: cartOut,
    run: (userId: number, a: { dish_id: string; quantity: number }) => commerce.updateCartItem(userId, a.dish_id, a.quantity),
  },
  view_cart: {
    description: "Show the current cart with totals, delivery fee, ETA and whether it is over the user's budget.",
    input: z.object({}),
    output: cartOut,
    run: (userId: number) => commerce.viewCart(userId),
  },
  preview_order: {
    description: "Make an order preview from the cart and get a confirmation_id (valid 5 minutes). Show the preview to the user and wait for an explicit 'yes' before place_order.",
    input: z.object({}),
    output: z.object({
      confirmation_id: z.string(), expires_at: z.string(),
      restaurant: z.object({ id: z.string(), name: z.string(), is_open: z.boolean() }).nullable(),
      items: z.array(cartItemOut), items_total: z.number(), delivery_fee: z.number(), total: z.number(),
      eta_minutes: z.number().nullable(), deliver_to: z.string(), over_budget: z.boolean(),
      requires_high_value_ack: z.boolean(), next_step: z.string(),
    }),
    run: (userId: number) => commerce.previewOrder(userId),
  },
  place_order: {
    description: "Place the order. Needs a valid, unused, unexpired confirmation_id from preview_order for the exact same cart. Only call after the user said yes. Orders above ₹2,000 also need high_value_ack=true after a second yes.",
    input: z.object({
      confirmation_id: z.string().describe("From preview_order"),
      high_value_ack: z.boolean().default(false),
    }),
    output: orderOut,
    run: (userId: number, a: { confirmation_id: string; high_value_ack?: boolean }) =>
      commerce.placeOrder(userId, a.confirmation_id, a.high_value_ack ?? false),
  },
  track_order: {
    description: "Status of an order (PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED or CANCELLED) with timeline and ETA. Without order_id, the latest order.",
    input: z.object({ order_id: z.string().optional() }),
    output: orderOut,
    run: (userId: number, a: { order_id?: string }) => commerce.trackOrder(userId, a.order_id),
  },
  cancel_order: {
    description: "Cancel an order. Allowed only while it is PLACED or ACCEPTED (before cooking starts).",
    input: z.object({ order_id: z.string() }),
    output: orderOut,
    run: (userId: number, a: { order_id: string }) => commerce.cancelOrder(userId, a.order_id),
  },
} as const;

export type ToolName = keyof typeof tools;

// Runs a tool safely: checks the input against its schema, and turns our
// TwiggyError into a normal "error" result instead of a crash.
export async function runTool(name: ToolName, userId: number, rawInput: unknown) {
  const t = tools[name];
  const parsed = t.input.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return { ok: false as const, error: { code: "BAD_INPUT", message: z.prettifyError(parsed.error) } };
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (t.run as (u: number, a: any) => Promise<unknown>)(userId, parsed.data);
    return { ok: true as const, result };
  } catch (e) {
    if (e instanceof commerce.TwiggyError) return { ok: false as const, error: { code: e.code, message: e.message } };
    console.error(`tool ${name} failed`, e);
    return { ok: false as const, error: { code: "INTERNAL", message: "Something went wrong. Try again." } };
  }
}
