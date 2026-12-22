// Loads the 120 restaurants and 3,000 dishes from data/ into Postgres.
// Run with: npm run db:seed   (safe to run again: it upserts by id)
import { config } from "dotenv";
config({ path: ".env.local" });

import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";

type RawRestaurant = {
  id: string; name: string; city: string; cuisine: string; description: string;
  lat: number; lng: number; rating: number; open_hours: string; is_open: boolean; price_band: number;
};
type RawDish = {
  id: string; restaurant_id: string; name: string; veg_type: string; jain_friendly: boolean;
  spice_level: number; allergens: string[]; price: number; prep_minutes: number; rating: number;
};

async function main() {
  // Imported here so dotenv has set DATABASE_URL first.
  const { db, schema } = await import("../src/db");

  const rs: RawRestaurant[] = JSON.parse(readFileSync("data/restaurants.json", "utf8"));
  const ds: RawDish[] = JSON.parse(readFileSync("data/dishes.json", "utf8"));

  await db.insert(schema.restaurants).values(rs.map((r) => ({
    id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, description: r.description,
    lat: r.lat, lng: r.lng, rating: r.rating, openHours: r.open_hours, isOpen: r.is_open,
    priceBand: r.price_band,
  }))).onConflictDoUpdate({
    target: schema.restaurants.id,
    set: { isOpen: sql`excluded.is_open`, description: sql`excluded.description` },
  });
  console.log(`restaurants: ${rs.length}`);

  // 3,000 rows in one request is too big, so insert 500 at a time.
  for (let i = 0; i < ds.length; i += 500) {
    await db.insert(schema.dishes).values(ds.slice(i, i + 500).map((d) => ({
      id: d.id, restaurantId: d.restaurant_id, name: d.name, vegType: d.veg_type,
      jainFriendly: d.jain_friendly, spiceLevel: d.spice_level, allergens: d.allergens,
      price: d.price, prepMinutes: d.prep_minutes, rating: d.rating,
    }))).onConflictDoNothing();
  }
  console.log(`dishes: ${ds.length}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
