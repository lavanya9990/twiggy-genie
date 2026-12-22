// Small helpers so every REST route handles auth and errors the same way.
import { userIdFromRequest, COOKIE_NAME } from "./auth";
import { TwiggyError } from "./commerce";

// Which HTTP status code each of our error codes should use.
const STATUS: Record<string, number> = {
  NOT_FOUND: 404, BAD_LOGIN: 401, EMAIL_TAKEN: 409, NOT_ALLOWED: 422,
  RESTAURANT_CLOSED: 409, OTHER_RESTAURANT: 409, CART_CHANGED: 409, CONFIRMATION_USED: 409,
  CONFIRMATION_EXPIRED: 410, TOO_LATE: 409, ALREADY_CANCELLED: 409,
};

// Runs fn and turns its result into JSON, or a TwiggyError into a JSON error.
export async function wrap(fn: () => Promise<unknown>): Promise<Response> {
  try {
    return Response.json(await fn());
  } catch (e) {
    if (e instanceof TwiggyError) {
      return Response.json({ error: { code: e.code, message: e.message } }, { status: STATUS[e.code] ?? 400 });
    }
    console.error(e);
    return Response.json({ error: { code: "INTERNAL", message: "Something went wrong." } }, { status: 500 });
  }
}

type Ctx = { params?: Promise<Record<string, string>> };

// For routes that need a logged-in user (cookie or "Authorization: Bearer").
export function withUser(fn: (userId: number, req: Request, params: Record<string, string>) => Promise<unknown>) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    const userId = await userIdFromRequest(req);
    if (!userId) return Response.json({ error: { code: "UNAUTHORIZED", message: "Log in first." } }, { status: 401 });
    const params = ctx?.params ? await ctx.params : {};
    return wrap(() => fn(userId, req, params));
  };
}

export function sessionCookie(token: string) {
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${30 * 24 * 3600}`;
}
export const clearCookie = `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`;

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try { return (await req.json()) as Record<string, unknown>; } catch { return {}; }
}
