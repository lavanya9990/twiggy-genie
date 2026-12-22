"use client";
// Sign up / log in form (M1). On success the server sets an httpOnly cookie.
import { useState } from "react";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"];

export default function AuthForm({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [form, setForm] = useState({ email: "", password: "", name: "", address: "", city: "Bengaluru", diet: "veg", budget: 500 });
  const [allergens, setAllergens] = useState<string[]>([]);
  const [error, setError] = useState("");
  const set = (k: string, v: string | number) => setForm({ ...form, [k]: v });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const body = mode === "login" ? { email: form.email, password: form.password } : { ...form, allergens };
    const res = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) return setError(data.error?.message ?? "Failed");
    onDone();
  }

  const input = "w-full rounded border border-zinc-300 px-3 py-2";
  return (
    <form onSubmit={submit} className="mx-auto mt-16 max-w-md space-y-3 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-orange-600">Twiggy Genie</h1>
      <div className="flex gap-2 text-sm">
        <button type="button" onClick={() => setMode("signup")} className={mode === "signup" ? "font-semibold underline" : ""}>Sign up</button>
        <button type="button" onClick={() => setMode("login")} className={mode === "login" ? "font-semibold underline" : ""}>Log in</button>
      </div>
      <input className={input} placeholder="Email" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} />
      <input className={input} placeholder="Password (8+ characters)" type="password" required minLength={8} value={form.password} onChange={(e) => set("password", e.target.value)} />
      {mode === "signup" && (
        <>
          <input className={input} placeholder="Name" value={form.name} onChange={(e) => set("name", e.target.value)} />
          <input className={input} placeholder="Delivery address" required value={form.address} onChange={(e) => set("address", e.target.value)} />
          <div className="flex gap-2">
            <select className={input} value={form.city} onChange={(e) => set("city", e.target.value)}>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select className={input} value={form.diet} onChange={(e) => set("diet", e.target.value)}>
              <option value="veg">Vegetarian</option><option value="jain">Jain</option>
              <option value="eggetarian">Eggetarian</option><option value="nonveg">Non-veg</option>
            </select>
          </div>
          <label className="block text-sm">Default budget (₹)
            <input className={input} type="number" min={50} value={form.budget} onChange={(e) => set("budget", Number(e.target.value))} />
          </label>
          <fieldset className="text-sm"><legend className="mb-1">Allergies</legend>
            <div className="flex flex-wrap gap-3">
              {ALLERGENS.map((a) => (
                <label key={a} className="flex items-center gap-1">
                  <input type="checkbox" checked={allergens.includes(a)}
                    onChange={(e) => setAllergens(e.target.checked ? [...allergens, a] : allergens.filter((x) => x !== a))} />
                  {a.replace("_", " ")}
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="w-full rounded bg-orange-600 py-2 font-semibold text-white">{mode === "signup" ? "Create account" : "Log in"}</button>
    </form>
  );
}
