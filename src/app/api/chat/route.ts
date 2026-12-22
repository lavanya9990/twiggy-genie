// POST /api/chat: the Genie chat, streamed to the browser with every tool call visible.
import { streamText, convertToModelMessages, isStepCount, createUIMessageStreamResponse, toUIMessageStream, type UIMessage } from "ai";
import { userIdFromRequest } from "@/lib/auth";
import { model, systemPrompt, genieTools } from "@/lib/genie";

export const maxDuration = 60;

export async function POST(req: Request) {
  const userId = await userIdFromRequest(req);
  if (!userId) return Response.json({ error: "Log in first." }, { status: 401 });

  const { messages }: { messages: UIMessage[] } = await req.json();
  const history = await convertToModelMessages(messages.slice(-30)); // last 30 messages is plenty

  const result = streamText({
    model: model(),
    instructions: await systemPrompt(userId),
    messages: history,
    tools: genieTools(userId, history),
    stopWhen: isStepCount(8), // at most 8 model steps per reply
  });
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      // Show a short, safe reason in the chat instead of a generic error.
      onError: (e) => {
        console.error("[chat]", e);
        const msg = e instanceof Error ? e.message : String(e);
        return /rate limit|429/i.test(msg) ? "RATE_LIMIT" : msg.slice(0, 160);
      },
    }),
  });
}
