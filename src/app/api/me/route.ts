// GET /api/me -> my profile.  PUT /api/me -> update diet, allergens, address, city, budget.
import { getUser } from "@/lib/commerce";
import { profileSchema, updateProfile } from "@/lib/auth";
import { withUser, readJson } from "@/lib/http";
import { TwiggyError } from "@/lib/commerce";
import { z } from "zod";

export const GET = withUser(async (userId) => {
  const u = await getUser(userId);
  return { id: u.id, email: u.email, name: u.name, address: u.address, city: u.city, diet: u.diet, allergens: u.allergens, budget: u.budget };
});

export const PUT = withUser(async (userId, req) => {
  const parsed = profileSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new TwiggyError("BAD_INPUT", z.prettifyError(parsed.error));
  await updateProfile(userId, parsed.data);
  return getUser(userId).then((u) => ({ ok: true, city: u.city, diet: u.diet, allergens: u.allergens, budget: u.budget }));
});
