// POST /api/auth/login  {email, password} -> sets the login cookie and returns the token
import { logIn } from "@/lib/auth";
import { wrap, readJson, sessionCookie } from "@/lib/http";

export async function POST(req: Request) {
  const body = await readJson(req);
  const res = await wrap(() => logIn(String(body.email ?? ""), String(body.password ?? "")).then(({ token }) => ({ token })));
  if (res.ok) {
    const { token } = await res.clone().json();
    res.headers.append("Set-Cookie", sessionCookie(token));
  }
  return res;
}
