// Order-status simulator (M2).
// Serverless functions can't run a background timer, so instead of a worker that
// updates the status, we work the status out from how long ago the order was placed.
// Same answer every time you ask, and nothing to keep running.

export const STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStatus = (typeof STATUSES)[number] | "CANCELLED";

// TIME_SCALE speeds the simulation up for demos: 10 means 10x faster than real time.
export function timeScale(): number {
  const s = Number(process.env.TIME_SCALE ?? "1");
  return Number.isFinite(s) && s > 0 ? s : 1;
}

export type Timeline = { status: OrderStatus; at: Date }[];

// When does each stage start? PLACED at once, ACCEPTED after 1 min,
// PREPARING after 2 min, OUT_FOR_DELIVERY when cooking is done, DELIVERED after travel.
export function timeline(placedAt: Date, prepMinutes: number, travelMinutes: number): Timeline {
  const scale = timeScale();
  const at = (min: number) => new Date(placedAt.getTime() + (min * 60_000) / scale);
  return [
    { status: "PLACED", at: at(0) },
    { status: "ACCEPTED", at: at(1) },
    { status: "PREPARING", at: at(2) },
    { status: "OUT_FOR_DELIVERY", at: at(2 + prepMinutes) },
    { status: "DELIVERED", at: at(2 + prepMinutes + travelMinutes) },
  ];
}

export function statusAt(
  order: { placedAt: Date; prepMinutes: number; travelMinutes: number; cancelledAt: Date | null },
  now: Date = new Date(),
): { status: OrderStatus; timeline: Timeline; etaAt: Date } {
  const tl = timeline(order.placedAt, order.prepMinutes, order.travelMinutes);
  const etaAt = tl[tl.length - 1].at;
  if (order.cancelledAt) return { status: "CANCELLED", timeline: tl.filter((s) => s.at <= order.cancelledAt!), etaAt };
  const reached = tl.filter((s) => s.at <= now);
  return { status: reached[reached.length - 1].status, timeline: reached, etaAt };
}

// Customers can cancel only before the kitchen starts cooking.
export function canCancel(status: OrderStatus): boolean {
  return status === "PLACED" || status === "ACCEPTED";
}
