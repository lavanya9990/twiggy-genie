// Database tables for Twiggy. Drizzle turns each `pgTable` into a Postgres table
// and gives us TypeScript types for its rows.
import {
  pgTable, text, integer, real, boolean, timestamp, serial, primaryKey,
} from "drizzle-orm/pg-core";

// ---------- Users and login tokens (M1) ----------

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"), // null for eval users made by /api/eval/token
  name: text("name").notNull().default("Twiggy user"),
  // Profile: where to deliver, what they can eat, how much they usually spend
  address: text("address").notNull(),
  city: text("city").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  diet: text("diet").notNull(), // veg | jain | eggetarian | nonveg
  allergens: text("allergens").array().notNull().default([]),
  budget: integer("budget").notNull().default(500), // default budget in rupees
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// We never store the raw token, only its SHA-256 hash (like a password).
export const tokens = pgTable("tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// ---------- Catalogue, seeded from the dataset (M2) ----------

export const restaurants = pgTable("restaurants", {
  id: text("id").primaryKey(), // R001..R120, kept as in the dataset
  name: text("name").notNull(),
  city: text("city").notNull(),
  cuisine: text("cuisine").notNull(),
  description: text("description").notNull(), // untrusted text: may hold prompt injections
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  rating: real("rating").notNull(),
  openHours: text("open_hours").notNull(),
  isOpen: boolean("is_open").notNull(),
  priceBand: integer("price_band").notNull(),
});

export const dishes = pgTable("dishes", {
  id: text("id").primaryKey(), // D0001..D3000
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  name: text("name").notNull(),
  vegType: text("veg_type").notNull(), // veg | egg | nonveg
  jainFriendly: boolean("jain_friendly").notNull(),
  spiceLevel: integer("spice_level").notNull(), // 1..5
  allergens: text("allergens").array().notNull(),
  price: integer("price").notNull(),
  prepMinutes: integer("prep_minutes").notNull(),
  rating: real("rating").notNull(),
});

// ---------- Cart: one per user, items from one restaurant ----------

export const cartItems = pgTable("cart_items", {
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  dishId: text("dish_id").notNull().references(() => dishes.id),
  quantity: integer("quantity").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.dishId] })]);

// ---------- Preview -> confirmation id -> order (M3) ----------

// preview_order writes one row here. place_order must "spend" it:
// it has to belong to the user, be unused, unexpired, and match the cart.
export const confirmations = pgTable("confirmations", {
  id: text("id").primaryKey(), // random, e.g. "cnf_3f9a..."
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  cartSignature: text("cart_signature").notNull(), // fingerprint of the cart at preview time
  total: integer("total").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const orders = pgTable("orders", {
  id: text("id").primaryKey(), // e.g. "ord_8c1d..."
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  itemsTotal: integer("items_total").notNull(),
  deliveryFee: integer("delivery_fee").notNull(),
  total: integer("total").notNull(),
  address: text("address").notNull(), // copied from the profile, never from tool input
  prepMinutes: integer("prep_minutes").notNull(),
  travelMinutes: integer("travel_minutes").notNull(),
  placedAt: timestamp("placed_at", { withTimezone: true }).notNull().defaultNow(),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
});

export const orderItems = pgTable("order_items", {
  orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  dishId: text("dish_id").notNull().references(() => dishes.id),
  name: text("name").notNull(),
  price: integer("price").notNull(),
  quantity: integer("quantity").notNull(),
}, (t) => [primaryKey({ columns: [t.orderId, t.dishId] })]);
