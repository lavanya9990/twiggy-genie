"use client";
// Live cart + latest order status. Refreshes when the chat changes and every 5 s.
import { useEffect, useState } from "react";

type Cart = { restaurant: { name: string } | null; items: { dish_id: string; name: string; quantity: number; line_total: number }[]; items_total: number; delivery_fee: number; total: number; eta_minutes: number | null; budget: number; over_budget: boolean };
type Order = { order_id: string; status: string; total: number; restaurant: { name: string }; estimated_delivery_at: string };

export default function CartPanel({ refreshKey }: { refreshKey: number }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [order, setOrder] = useState<Order | null>(null);

  useEffect(() => {
    const load = async () => {
      const c = await fetch("/api/cart"); if (c.ok) setCart(await c.json());
      const o = await fetch("/api/orders/latest"); setOrder(o.ok ? await o.json() : null);
    };
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [refreshKey]);

  return (
    <aside className="space-y-4">
      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <h2 className="mb-2 font-semibold">Cart {cart?.restaurant ? `· ${cart.restaurant.name}` : ""}</h2>
        {!cart?.items.length ? <p className="text-sm text-zinc-500">Empty</p> : (
          <>
            <ul className="space-y-1 text-sm">
              {cart.items.map((i) => <li key={i.dish_id} className="flex justify-between"><span>{i.quantity} × {i.name}</span><span>₹{i.line_total}</span></li>)}
            </ul>
            <div className="mt-2 border-t pt-2 text-sm">
              <div className="flex justify-between"><span>Delivery</span><span>₹{cart.delivery_fee}</span></div>
              <div className="flex justify-between font-semibold"><span>Total</span><span>₹{cart.total}</span></div>
              <div className="text-zinc-500">ETA ~{cart.eta_minutes} min</div>
              {cart.over_budget && <div className="text-amber-600">Over your ₹{cart.budget} budget</div>}
            </div>
          </>
        )}
      </div>
      {order && (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 text-sm">
          <h2 className="mb-1 font-semibold">Latest order</h2>
          <div>{order.restaurant.name} · ₹{order.total}</div>
          <div className="font-mono text-orange-600">{order.status}</div>
          {/* A cancelled order never arrives, so show no time for it. */}
          {order.status !== "CANCELLED" && (
            <div className="text-zinc-500">
              {order.status === "DELIVERED" ? "Delivered" : "Arrives"} ~{new Date(order.estimated_delivery_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
