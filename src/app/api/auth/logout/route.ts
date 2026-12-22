// POST /api/auth/logout -> deletes the token and the cookie
import { revokeToken, tokenFromRequest } from "@/lib/auth";
import { clearCookie } from "@/lib/http";

export async function POST(req: Request) {
  const token = tokenFromRequest(req);
  if (token) await revokeToken(token);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearCookie } });
}
