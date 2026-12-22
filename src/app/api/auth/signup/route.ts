// POST /api/auth/signup  {email, password, name?, address, city, diet, allergens, budget}
import { signUp, profileSchema } from "@/lib/auth";
import { wrap, readJson, sessionCookie } from "@/lib/http";
import { z } from "zod";

const bodySchema = profileSchema.extend({ email: z.email(), password: z.string() });

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await readJson(req));
  if (!parsed.success) return Response.json({ error: { code: "BAD_INPUT", message: z.prettifyError(parsed.error) } }, { status: 400 });
  const { email, password, ...profile } = parsed.data;
  const res = await wrap(async () => {
    const { token } = await signUp(email, password, profile);
    return { token };
  });
  if (res.ok) {
    const { token } = await res.clone().json();
    res.headers.append("Set-Cookie", sessionCookie(token));
  }
  return res;
}
