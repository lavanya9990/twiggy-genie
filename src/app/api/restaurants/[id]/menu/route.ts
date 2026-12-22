// GET /api/restaurants/R001/menu
import { getMenu } from "@/lib/commerce";
import { withUser } from "@/lib/http";

export const GET = withUser((userId, _req, params) => getMenu(userId, params.id));
