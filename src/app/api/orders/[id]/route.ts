// GET /api/orders/ord_xxx -> status and timeline ("latest" for the newest order)
import { trackOrder } from "@/lib/commerce";
import { withUser } from "@/lib/http";

export const GET = withUser((userId, _req, params) => trackOrder(userId, params.id === "latest" ? undefined : params.id));
