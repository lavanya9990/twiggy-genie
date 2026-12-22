// One shared database client. Neon's HTTP driver sends each query as a
// normal HTTPS request, which suits Vercel's short-lived serverless functions.
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// During `next build` the env may be missing; we only need it when a query runs.
const url = process.env.DATABASE_URL || "postgresql://missing:missing@localhost/missing";
if (!process.env.DATABASE_URL) console.warn("DATABASE_URL is not set: database calls will fail.");

export const db = drizzle(url, { schema });
export { schema };
