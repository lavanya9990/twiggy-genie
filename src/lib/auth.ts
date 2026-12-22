// Sign up, log in, and turning a token back into a user (M1).
// The same token works as a website cookie and as the MCP "Authorization: Bearer" token.
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { CITY_CENTRES } from "./eta";
import { DIETS, ALLERGENS } from "./guardrails";
import { TwiggyError } from "./commerce";

const { users, tokens } = schema;
const TOKEN_DAYS = 30;
export const COOKIE_NAME = "twiggy_token";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export const CITIES = Object.keys(CITY_CENTRES) as [string, ...string[]];

// Accepts "bengaluru", "BANGALORE", "Bangalore" etc. and returns our spelling.
export function normaliseCity(city: string): string {
  const c = city.trim().toLowerCase();
  if (c === "bangalore") return "Bengaluru";
  if (c === "new delhi") return "Delhi";
  if (c === "bombay") return "Mumbai";
  if (c === "madras") return "Chennai";
  const hit = CITIES.find((x) => x.toLowerCase() === c);
  if (!hit) throw new TwiggyError("BAD_CITY", `Twiggy delivers only in ${CITIES.join(", ")}.`);
  return hit;
}

export const profileSchema = z.object({
  diet: z.enum(DIETS),
  allergens: z.array(z.string().trim().toLowerCase()).default([]),
  city: z.string(),
  budget: z.number().int().positive().max(100000).default(500),
  address: z.string().trim().min(3).max(200).optional(),
  name: z.string().trim().min(1).max(80).optional(),
});
export type ProfileInput = z.infer<typeof profileSchema>;

// Turns profile input into the columns we store. Location = city centre (no geocoding API).
function profileColumns(p: ProfileInput) {
  const city = normaliseCity(p.city);
  const known = new Set<string>(ALLERGENS);
  // "peanuts" -> "peanut", "tree nuts" -> "tree_nut"
  const allergens = [...new Set(p.allergens.map((a) => a.replace(/\s+/g, "_").replace(/s$/, "")))]
    .map((a) => (a === "nut" ? "tree_nut" : a))
    .filter((a) => known.has(a));
  return {
    city, diet: p.diet, allergens, budget: p.budget,
    address: p.address ?? `${city} city centre`,
    lat: CITY_CENTRES[city].lat, lng: CITY_CENTRES[city].lng,
    ...(p.name ? { name: p.name } : {}),
  };
}

export async function issueToken(userId: number): Promise<string> {
  const token = "tg_" + randomBytes(32).toString("base64url");
  await db.insert(tokens).values({
    tokenHash: sha256(token), userId,
    expiresAt: new Date(Date.now() + TOKEN_DAYS * 24 * 3600_000),
  });
  return token; // shown once; we only keep the hash
}

export async function signUp(email: string, password: string, profile: ProfileInput) {
  if (password.length < 8) throw new TwiggyError("WEAK_PASSWORD", "Password must be at least 8 characters.");
  const e = email.trim().toLowerCase();
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, e));
  if (exists) throw new TwiggyError("EMAIL_TAKEN", "An account with this email already exists.");
  const [u] = await db.insert(users).values({
    email: e, passwordHash: await bcrypt.hash(password, 10), ...profileColumns(profile),
  }).returning({ id: users.id });
  return { userId: u.id, token: await issueToken(u.id) };
}

export async function logIn(email: string, password: string) {
  const [u] = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase()));
  // Same message for "no such user" and "wrong password", so emails can't be guessed.
  if (!u?.passwordHash || !(await bcrypt.compare(password, u.passwordHash))) {
    throw new TwiggyError("BAD_LOGIN", "Wrong email or password.");
  }
  return { userId: u.id, token: await issueToken(u.id) };
}

// For POST /api/eval/token: a fresh user with the given profile, no password.
export async function createEvalUser(profile: ProfileInput) {
  const [u] = await db.insert(users).values({
    email: `eval-${randomBytes(8).toString("hex")}@eval.twiggy.test`,
    name: "Eval user",
    ...profileColumns(profile),
  }).returning({ id: users.id });
  return { userId: u.id, token: await issueToken(u.id) };
}

export async function updateProfile(userId: number, profile: ProfileInput) {
  await db.update(users).set(profileColumns(profile)).where(eq(users.id, userId));
}

// Token -> user id, or null if missing, unknown or expired.
export async function userIdFromToken(token: string | null | undefined): Promise<number | null> {
  if (!token) return null;
  const [row] = await db.select({ userId: tokens.userId }).from(tokens)
    .where(and(eq(tokens.tokenHash, sha256(token)), gt(tokens.expiresAt, new Date())));
  return row?.userId ?? null;
}

export async function revokeToken(token: string) {
  await db.delete(tokens).where(eq(tokens.tokenHash, sha256(token)));
}

// Reads "Authorization: Bearer <token>" first, then the website cookie.
export function tokenFromRequest(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  const cookie = req.headers.get("cookie") ?? "";
  const m = cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

export async function userIdFromRequest(req: Request): Promise<number | null> {
  return userIdFromToken(tokenFromRequest(req));
}
