// POST /api/eval/token  (required by the contest's automated tests)
// Body: {"diet":"veg"|"jain"|"eggetarian"|"nonveg","allergens":[...],"city":"...","budget":500}
// Creates a fresh user with that profile and returns {"token": "..."} for use as the MCP bearer token.
import { createEvalUser, profileSchema } from "@/lib/auth";
import { TwiggyError } from "@/lib/commerce";
import { z } from "zod";

export async function POST(req: Request) {
  let body: unknown;
  try { body = await req.json(); } catch { return Response.json({ error: "Body must be JSON." }, { status: 400 }); }
  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: z.prettifyError(parsed.error) }, { status: 400 });
  try {
    const { token } = await createEvalUser(parsed.data);
    return Response.json({ token });
  } catch (e) {
    if (e instanceof TwiggyError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
