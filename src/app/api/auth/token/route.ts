// POST /api/auth/token: a logged-in user gets a new token to paste into an MCP client.
import { issueToken } from "@/lib/auth";
import { withUser } from "@/lib/http";

export const POST = withUser(async (userId) => ({ token: await issueToken(userId) }));
