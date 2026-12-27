"use client";
// The Genie chat: streamed replies, each tool call shown as a small trace line (G1).
import { useChat } from "@ai-sdk/react";
import { useState } from "react";
import { stripBold } from "@/lib/text";

export default function Chat({ onActivity }: { onActivity: () => void }) {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error } = useChat({ onFinish: onActivity });

  return (
    <div className="flex h-[80vh] flex-col rounded-xl border border-zinc-200 bg-white">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && <p className="text-sm text-zinc-500">Try: “something spicy under ₹300 that arrives in 30 minutes”</p>}
        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "text-right" : ""}>
            {m.parts.map((p, i) => {
              if (p.type === "text") {
                return <div key={i} className={`inline-block whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${m.role === "user" ? "bg-orange-600 text-white" : "bg-zinc-100"}`}>{m.role === "user" ? p.text : stripBold(p.text)}</div>;
              }
              if (p.type.startsWith("tool-")) {
                const t = p as { type: string; state: string; input?: unknown; output?: { ok?: boolean; error?: { message: string } } };
                const failed = t.output && t.output.ok === false;
                return (
                  <details key={i} className="my-1 text-xs text-zinc-500">
                    <summary className={failed ? "text-red-600" : ""}>
                      🔧 {t.type.slice(5)} {t.state === "output-available" ? (failed ? `✗ ${t.output?.error?.message}` : "✓") : "…"}
                    </summary>
                    <pre className="overflow-x-auto rounded bg-zinc-50 p-2">{JSON.stringify({ input: t.input, output: t.output }, null, 2).slice(0, 3000)}</pre>
                  </details>
                );
              }
              return null;
            })}
            {/* If the model used tools but wrote no words, still tell the user what changed. */}
            {m.role === "assistant" && status === "ready" && m.id === messages.at(-1)?.id &&
              m.parts.some((p) => p.type.startsWith("tool-")) && !m.parts.some((p) => p.type === "text" && p.text.trim()) && (
              <p className="text-sm text-zinc-600">Done. Your cart on the right is updated. Say “show the preview” when you’re ready to order.</p>
            )}
          </div>
        ))}
        {status === "submitted" && <p className="text-xs text-zinc-400">Genie is thinking…</p>}
        {error && (
          <p className="text-sm text-red-600">
            {error.message.includes("RATE_LIMIT")
              ? "Genie is busy right now (free AI limit). Please send your message again in a minute."
              : `Something went wrong: ${error.message}. Please send your message again.`}
          </p>
        )}
      </div>
      <form className="flex gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); if (!input.trim()) return; sendMessage({ text: input }); setInput(""); }}>
        <input className="flex-1 rounded border border-zinc-300 px-3 py-2" value={input} onChange={(e) => setInput(e.target.value)} placeholder="What would you like to eat?" />
        <button className="rounded bg-orange-600 px-4 font-semibold text-white" disabled={status === "streaming" || status === "submitted"}>Send</button>
      </form>
    </div>
  );
}
