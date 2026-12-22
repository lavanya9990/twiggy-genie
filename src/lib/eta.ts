// Delivery ETA = prep time + travel time (brief, M2).

// Straight-line distance between two points on Earth, in km (haversine formula).
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371; // Earth's radius in km
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Assumption: a rider averages 20 km/h in city traffic (3 min per km),
// plus 5 minutes to pick up and hand over.
export const RIDER_KMPH = 20;
export const HANDOVER_MIN = 5;

export function travelMinutes(km: number): number {
  return Math.round(HANDOVER_MIN + (km / RIDER_KMPH) * 60);
}

export function etaMinutes(prepMinutes: number, km: number): number {
  return prepMinutes + travelMinutes(km);
}

// Delivery fee. Twiggy runs free delivery, so "under ₹300" always means the same
// number the user sees as the total. Kept as a function so a real fee can be added later.
export function deliveryFee(): number {
  return 0;
}

// City centres, used as the default delivery point when a profile only has a city
// (for example users made by /api/eval/token).
export const CITY_CENTRES: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};
