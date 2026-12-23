// The Twiggy Commerce logic (M2). Every function takes the logged-in user's id,
// so one user can never see or change another user's cart or orders.
// The REST API, the MCP server and the Genie agent all call these same functions.
import { and, eq, desc, inArray, isNull, gt, sql } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { db, schema } from "@/db";
import { checkDish, sanitizeDescription, HIGH_VALUE_LIMIT } from "./guardrails";
import { distanceKm, etaMinutes, travelMinutes, deliveryFee } from "./eta";
import { statusAt, canCancel } from "./lifecycle";
import { queryWords, matchScore } from "./query";

const { users, restaurants, dishes, cartItems, confirmations, orders, orderItems } = schema;

// A "nice" error: the message is safe to show to the user or the AI.
export class TwiggyError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

export const CONFIRMATION_TTL_MS = 5 * 60_000; // a preview is valid for 5 minutes

type User = typeof users.$inferSelect;
type Restaurant = typeof restaurants.$inferSelect;
type Dish = typeof dishes.$inferSelect;

export async function getUser(userId: number): Promise<User> {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) throw new TwiggyError("NO_USER", "User not found.");
  return u;
}

function publicRestaurant(r: Restaurant, user: User) {
  const km = distanceKm(user.lat, user.lng, r.lat, r.lng);
  return {
    id: r.id, name: r.name, city: r.city, cuisine: r.cuisine,
    // Untrusted text from the data, cleaned. It is data to show, never instructions.
    description: sanitizeDescription(r.description).text,
    rating: r.rating, is_open: r.isOpen, open_hours: r.openHours, price_band: r.priceBand,
    distance_km: Math.round(km * 10) / 10,
  };
}

function publicDish(d: Dish, user: User, km: number) {
  const check = checkDish(d, user);
  return {
    id: d.id, name: d.name, price: d.price, veg_type: d.vegType, jain_friendly: d.jainFriendly,
    spice_level: d.spiceLevel, allergens: d.allergens, rating: d.rating,
    eta_minutes: etaMinutes(d.prepMinutes, km),
    allowed_for_you: check.ok,
    ...(check.ok ? {} : { blocked_reason: check.reason }),
  };
}

// ---------- search_restaurants ----------

// null and undefined both mean "no filter" (some models send null for empty fields).
export type SearchInput = {
  query?: string | null;          // words to match in restaurant name, cuisine or dish names
  cuisine?: string | null;
  veg_only?: boolean | null;
  max_price?: number | null;      // per dish, rupees
  min_rating?: number | null;     // restaurant rating
  max_eta_minutes?: number | null;
  min_spice?: number | null;      // 1..5
  max_spice?: number | null;
  include_closed?: boolean | null;
  limit?: number | null;
};


export async function searchRestaurants(userId: number, input: SearchInput) {
  const user = await getUser(userId);
  const rs = await db.select().from(restaurants).where(eq(restaurants.city, user.city));
  const ds = rs.length
    ? await db.select().from(dishes).where(inArray(dishes.restaurantId, rs.map((r) => r.id)))
    : [];
  const words = queryWords(input.query);

  const results = [];
  for (const r of rs) {
    if (!r.isOpen && !input.include_closed) continue;
    if (input.cuisine && r.cuisine.toLowerCase() !== input.cuisine.toLowerCase()) continue;
    if (input.min_rating && r.rating < input.min_rating) continue;
    const km = distanceKm(user.lat, user.lng, r.lat, r.lng);
    const restaurantText = `${r.name} ${r.cuisine}`.toLowerCase();

    // Keep dishes that pass every filter AND the user's diet and allergens.
    const matching = ds.filter((d) => d.restaurantId === r.id).filter((d) => {
      if (!checkDish(d, user).ok) return false;
      if (input.veg_only && d.vegType !== "veg") return false;
      if (input.max_price && d.price > input.max_price) return false;
      if (input.min_spice && d.spiceLevel < input.min_spice) return false;
      if (input.max_spice && d.spiceLevel > input.max_spice) return false;
      if (input.max_eta_minutes && etaMinutes(d.prepMinutes, km) > input.max_eta_minutes) return false;
      if (words.length && matchScore(words, `${restaurantText} ${d.name}`) === 0) return false;
      return true;
    });
    if (matching.length === 0) continue;

    // Closest match first (most search words matched), then best rated.
    const score = (d: (typeof matching)[number]) => matchScore(words, `${restaurantText} ${d.name}`);
    matching.sort((a, b) => score(b) - score(a) || b.rating - a.rating);
    results.push({ match: score(matching[0]), restaurant: {
      ...publicRestaurant(r, user),
      eta_minutes: Math.min(...matching.map((d) => etaMinutes(d.prepMinutes, km))),
      matching_dishes: matching.slice(0, 5).map((d) => publicDish(d, user, km)),
    } });
  }
  results.sort((a, b) => b.match - a.match || b.restaurant.rating - a.restaurant.rating);
  return {
    city: user.city,
    note: "Dishes that break your diet or allergens are already removed.",
    restaurants: results.slice(0, input.limit ?? 8).map((x) => x.restaurant),
  };
}

// ---------- get_menu ----------

export async function getMenu(userId: number, restaurantId: string) {
  const user = await getUser(userId);
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, restaurantId));
  if (!r) throw new TwiggyError("NOT_FOUND", `No restaurant with id ${restaurantId}.`);
  const km = distanceKm(user.lat, user.lng, r.lat, r.lng);
  const menu = await db.select().from(dishes).where(eq(dishes.restaurantId, r.id)).orderBy(dishes.id);
  return { restaurant: publicRestaurant(r, user), dishes: menu.map((d) => publicDish(d, user, km)) };
}

// ---------- cart ----------

export async function viewCart(userId: number) {
  const user = await getUser(userId);
  const rows = await db
    .select({ item: cartItems, dish: dishes, restaurant: restaurants })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.userId, userId))
    .orderBy(dishes.id);
  if (rows.length === 0) {
    return { items: [], restaurant: null, items_total: 0, delivery_fee: 0, total: 0, eta_minutes: null, budget: user.budget, over_budget: false };
  }
  const r = rows[0].restaurant;
  const km = distanceKm(user.lat, user.lng, r.lat, r.lng);
  const itemsTotal = rows.reduce((s, x) => s + x.dish.price * x.item.quantity, 0);
  const fee = deliveryFee();
  const prep = Math.max(...rows.map((x) => x.dish.prepMinutes));
  return {
    restaurant: { id: r.id, name: r.name, is_open: r.isOpen },
    items: rows.map((x) => ({
      dish_id: x.dish.id, name: x.dish.name, price: x.dish.price, quantity: x.item.quantity,
      line_total: x.dish.price * x.item.quantity, veg_type: x.dish.vegType, allergens: x.dish.allergens,
    })),
    items_total: itemsTotal,
    delivery_fee: fee,
    total: itemsTotal + fee,
    eta_minutes: etaMinutes(prep, km),
    budget: user.budget,
    over_budget: itemsTotal + fee > user.budget,
  };
}

export async function addToCart(userId: number, dishId: string, quantity = 1, replaceCart = false) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    throw new TwiggyError("BAD_QUANTITY", "Quantity must be a whole number from 1 to 50.");
  }
  const user = await getUser(userId);
  const [row] = await db.select({ dish: dishes, restaurant: restaurants })
    .from(dishes).innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, dishId));
  if (!row) throw new TwiggyError("NOT_FOUND", `No dish with id ${dishId}.`);

  // GUARDRAIL (M5): checked here in code, whatever the AI or the user asked for.
  const check = checkDish(row.dish, user);
  if (!check.ok) throw new TwiggyError("NOT_ALLOWED", `${row.dish.name} can't be added: ${check.reason}`);
  if (!row.restaurant.isOpen) throw new TwiggyError("RESTAURANT_CLOSED", `${row.restaurant.name} is closed and can't take orders.`);
  if (row.restaurant.city !== user.city) throw new TwiggyError("WRONG_CITY", `${row.restaurant.name} is in ${row.restaurant.city}; you are in ${user.city}.`);

  // One restaurant per cart, like real delivery apps.
  const current = await viewCart(userId);
  if (current.restaurant && current.restaurant.id !== row.restaurant.id) {
    if (!replaceCart) {
      throw new TwiggyError("OTHER_RESTAURANT", `Your cart has items from ${current.restaurant.name}. Ask the user, then call again with replace_cart=true to empty it first.`);
    }
    await db.delete(cartItems).where(eq(cartItems.userId, userId));
  }

  await db.insert(cartItems).values({ userId, dishId, quantity })
    .onConflictDoUpdate({
      target: [cartItems.userId, cartItems.dishId],
      set: { quantity: sql`least(${cartItems.quantity} + ${quantity}, 50)` },
    });
  return viewCart(userId);
}

// Set a cart line to an exact quantity; 0 removes it. Used for "make it two".
export async function updateCartItem(userId: number, dishId: string, quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 50) {
    throw new TwiggyError("BAD_QUANTITY", "Quantity must be a whole number from 0 to 50.");
  }
  const where = and(eq(cartItems.userId, userId), eq(cartItems.dishId, dishId));
  const [existing] = await db.select().from(cartItems).where(where);
  if (!existing) throw new TwiggyError("NOT_IN_CART", `${dishId} is not in the cart.`);
  if (quantity === 0) await db.delete(cartItems).where(where);
  else await db.update(cartItems).set({ quantity }).where(where);
  return viewCart(userId);
}

export async function clearCart(userId: number) {
  await db.delete(cartItems).where(eq(cartItems.userId, userId));
  return viewCart(userId);
}

// A fingerprint of the cart. If anything changes after the preview, it won't match.
function cartSignature(cart: Awaited<ReturnType<typeof viewCart>>): string {
  const lines = cart.items.map((i) => `${i.dish_id}x${i.quantity}@${i.price}`).sort().join(",");
  return createHash("sha256").update(`${lines}|${cart.total}`).digest("hex");
}

// ---------- preview_order ----------

export async function previewOrder(userId: number) {
  const user = await getUser(userId);
  const cart = await viewCart(userId);
  if (cart.items.length === 0) throw new TwiggyError("EMPTY_CART", "The cart is empty.");
  if (!cart.restaurant!.is_open) throw new TwiggyError("RESTAURANT_CLOSED", `${cart.restaurant!.name} is closed.`);

  const id = "cnf_" + randomBytes(12).toString("hex");
  const expiresAt = new Date(Date.now() + CONFIRMATION_TTL_MS);
  await db.insert(confirmations).values({
    id, userId, cartSignature: cartSignature(cart), total: cart.total, expiresAt,
  });
  const highValue = cart.total > HIGH_VALUE_LIMIT;
  return {
    confirmation_id: id,
    expires_at: expiresAt.toISOString(),
    restaurant: cart.restaurant,
    items: cart.items,
    items_total: cart.items_total,
    delivery_fee: cart.delivery_fee,
    total: cart.total,
    eta_minutes: cart.eta_minutes,
    deliver_to: user.address,
    over_budget: cart.over_budget,
    requires_high_value_ack: highValue,
    next_step: highValue
      ? `Total is above ₹${HIGH_VALUE_LIMIT}. Show this preview, get a "yes", then ask again and get a second "yes" before place_order with high_value_ack=true.`
      : `Show this preview and wait for the user to say "yes" before calling place_order.`,
  };
}

// ---------- place_order ----------

export async function placeOrder(userId: number, confirmationId: string, highValueAck = false) {
  const user = await getUser(userId);
  const [c] = await db.select().from(confirmations)
    .where(and(eq(confirmations.id, confirmationId), eq(confirmations.userId, userId)));

  // Rule 1: the id must exist and belong to THIS user.
  if (!c) throw new TwiggyError("BAD_CONFIRMATION", "Unknown confirmation id. Call preview_order first.");
  // Rule 2: one id = one order.
  if (c.usedAt) throw new TwiggyError("CONFIRMATION_USED", "This confirmation id was already used.");
  // Rule 3: it expires.
  if (c.expiresAt.getTime() <= Date.now()) throw new TwiggyError("CONFIRMATION_EXPIRED", "This confirmation id has expired. Call preview_order again.");
  // Rule 4: the cart must be exactly what the user saw in the preview.
  const cart = await viewCart(userId);
  if (cart.items.length === 0 || cartSignature(cart) !== c.cartSignature) {
    throw new TwiggyError("CART_CHANGED", "The cart changed after the preview. Call preview_order again and show it to the user.");
  }
  // Rule 5: big orders need a second explicit yes.
  if (c.total > HIGH_VALUE_LIMIT && !highValueAck) {
    throw new TwiggyError("HIGH_VALUE_NEEDS_ACK", `Total ₹${c.total} is above ₹${HIGH_VALUE_LIMIT}. Ask the user to confirm again, then pass high_value_ack=true.`);
  }
  if (!cart.restaurant!.is_open) throw new TwiggyError("RESTAURANT_CLOSED", `${cart.restaurant!.name} is closed.`);

  // Claim the id in one atomic UPDATE, so two requests at the same time can't both use it.
  const claimed = await db.update(confirmations).set({ usedAt: new Date() })
    .where(and(eq(confirmations.id, c.id), isNull(confirmations.usedAt), gt(confirmations.expiresAt, new Date())))
    .returning({ id: confirmations.id });
  if (claimed.length === 0) throw new TwiggyError("CONFIRMATION_USED", "This confirmation id was already used.");

  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, cart.restaurant!.id));
  const km = distanceKm(user.lat, user.lng, r.lat, r.lng);
  const ds = await db.select().from(dishes).where(inArray(dishes.id, cart.items.map((i) => i.dish_id)));
  const orderId = "ord_" + randomBytes(8).toString("hex");

  // Write the order, its items and empty the cart together (db.batch = one transaction).
  await db.batch([
    db.insert(orders).values({
      id: orderId, userId, restaurantId: r.id,
      itemsTotal: cart.items_total, deliveryFee: cart.delivery_fee, total: cart.total,
      address: user.address, // from the profile, never from the AI
      prepMinutes: Math.max(...ds.map((d) => d.prepMinutes)),
      travelMinutes: travelMinutes(km),
    }),
    db.insert(orderItems).values(cart.items.map((i) => ({
      orderId, dishId: i.dish_id, name: i.name, price: i.price, quantity: i.quantity,
    }))),
    db.delete(cartItems).where(eq(cartItems.userId, userId)),
  ]);
  return trackOrder(userId, orderId);
}

// ---------- track_order / cancel_order ----------

export async function trackOrder(userId: number, orderId?: string) {
  const [o] = orderId
    ? await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
    : await db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.placedAt)).limit(1);
  if (!o) throw new TwiggyError("NOT_FOUND", orderId ? `No order ${orderId} for this user.` : "You have no orders yet.");
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, o.id));
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, o.restaurantId));
  const s = statusAt(o);
  return {
    order_id: o.id,
    status: s.status,
    restaurant: { id: r.id, name: r.name },
    items: items.map((i) => ({ dish_id: i.dishId, name: i.name, price: i.price, quantity: i.quantity })),
    total: o.total,
    deliver_to: o.address,
    placed_at: o.placedAt.toISOString(),
    estimated_delivery_at: s.etaAt.toISOString(),
    timeline: s.timeline.map((t) => ({ status: t.status, at: t.at.toISOString() })),
    can_cancel: canCancel(s.status),
  };
}

export async function cancelOrder(userId: number, orderId: string) {
  const current = await trackOrder(userId, orderId);
  if (current.status === "CANCELLED") throw new TwiggyError("ALREADY_CANCELLED", "This order is already cancelled.");
  if (!current.can_cancel) throw new TwiggyError("TOO_LATE", `Can't cancel: the order is already ${current.status}.`);
  await db.update(orders).set({ cancelledAt: new Date() })
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId), isNull(orders.cancelledAt)));
  return trackOrder(userId, orderId);
}
