// POST /api/orders {confirmation_id, high_value_ack?} -> places the order
import { placeOrder } from "@/lib/commerce";
import { withUser, readJson } from "@/lib/http";

export const POST = withUser(async (userId, req) => {
  const b = await readJson(req);
  return placeOrder(userId, String(b.confirmation_id ?? ""), b.high_value_ack === true);
});
