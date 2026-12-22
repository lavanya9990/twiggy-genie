// GET    /api/cart                               view cart
// POST   /api/cart {dish_id, quantity, replace_cart}   add
// PATCH  /api/cart {dish_id, quantity}           set quantity (0 removes)
// DELETE /api/cart                               empty the cart
import { viewCart, addToCart, updateCartItem, clearCart } from "@/lib/commerce";
import { withUser, readJson } from "@/lib/http";

export const GET = withUser((userId) => viewCart(userId));
export const POST = withUser(async (userId, req) => {
  const b = await readJson(req);
  return addToCart(userId, String(b.dish_id), Number(b.quantity ?? 1), b.replace_cart === true);
});
export const PATCH = withUser(async (userId, req) => {
  const b = await readJson(req);
  return updateCartItem(userId, String(b.dish_id), Number(b.quantity));
});
export const DELETE = withUser((userId) => clearCart(userId));
