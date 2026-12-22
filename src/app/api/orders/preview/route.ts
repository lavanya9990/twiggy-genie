// POST /api/orders/preview -> {confirmation_id, total, ...}
import { previewOrder } from "@/lib/commerce";
import { withUser } from "@/lib/http";

export const POST = withUser((userId) => previewOrder(userId));
