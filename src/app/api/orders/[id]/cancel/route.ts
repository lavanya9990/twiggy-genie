// POST /api/orders/ord_xxx/cancel
import { cancelOrder } from "@/lib/commerce";
import { withUser } from "@/lib/http";

export const POST = withUser((userId, _req, params) => cancelOrder(userId, params.id));
