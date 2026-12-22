// GET /api/restaurants?query=&cuisine=&veg_only=&max_price=&min_rating=&max_eta_minutes=&min_spice=&max_spice=
import { searchRestaurants } from "@/lib/commerce";
import { withUser } from "@/lib/http";

export const GET = withUser(async (userId, req) => {
  const q = new URL(req.url).searchParams;
  const num = (k: string) => (q.get(k) ? Number(q.get(k)) : undefined);
  return searchRestaurants(userId, {
    query: q.get("query") ?? undefined,
    cuisine: q.get("cuisine") ?? undefined,
    veg_only: q.get("veg_only") === "true",
    max_price: num("max_price"), min_rating: num("min_rating"), max_eta_minutes: num("max_eta_minutes"),
    min_spice: num("min_spice"), max_spice: num("max_spice"),
    include_closed: q.get("include_closed") === "true",
  });
});
