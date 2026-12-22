"use client";
// Home page: login form if logged out, otherwise chat + cart side by side.
import { useEffect, useState } from "react";
import AuthForm from "@/components/AuthForm";
import Chat from "@/components/Chat";
import CartPanel from "@/components/CartPanel";

type Me = { name: string; city: string; diet: string; allergens: string[]; budget: number; address: string };

export default function Home() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [refreshKey, setRefreshKey] = useState(0);
  const [mcpToken, setMcpToken] = useState("");

  const loadMe = async () => {
    const r = await fetch("/api/me");
    setMe(r.ok ? await r.json() : null);
  };
  useEffect(() => {
    fetch("/api/me").then((r) => (r.ok ? r.json() : null)).then(setMe);
  }, []);

  if (me === undefined) return <p className="p-8">Loading…</p>;
  if (me === null) return <AuthForm onDone={loadMe} />;

  return (
    <main className="mx-auto max-w-6xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-orange-600">Twiggy Genie</h1>
        <div className="text-sm text-zinc-600">
          {me.name} · {me.city} · {me.diet}{me.allergens.length ? ` · no ${me.allergens.join(", ")}` : ""} · ₹{me.budget}
          <button className="ml-3 underline" onClick={async () => { const r = await fetch("/api/auth/token", { method: "POST" }); setMcpToken((await r.json()).token); }}>MCP token</button>
          <button className="ml-3 underline" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); setMe(null); }}>Log out</button>
        </div>
      </header>
      {mcpToken && <p className="mb-3 break-all rounded bg-amber-50 p-2 text-xs">Bearer token for /mcp (shown once): <code>{mcpToken}</code></p>}
      <div className="grid gap-4 md:grid-cols-[1fr_320px]">
        <Chat onActivity={() => setRefreshKey((k) => k + 1)} />
        <CartPanel refreshKey={refreshKey} />
      </div>
    </main>
  );
}
