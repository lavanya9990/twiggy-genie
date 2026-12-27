import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { checkDish, fitsDiet, sanitizeDescription } from "../src/lib/guardrails";
import { distanceKm, etaMinutes, travelMinutes } from "../src/lib/eta";
import { statusAt, canCancel } from "../src/lib/lifecycle";
import { queryWords, matchScore } from "../src/lib/query";
import { stripBold } from "../src/lib/text";

const dish = (vegType: string, jainFriendly = false, allergens: string[] = []) => ({ vegType, jainFriendly, allergens });

describe("diet rules", () => {
  it("veg user gets only veg", () => {
    expect(fitsDiet(dish("veg"), "veg")).toBe(true);
    expect(fitsDiet(dish("egg"), "veg")).toBe(false);
    expect(fitsDiet(dish("nonveg"), "veg")).toBe(false);
  });
  it("eggetarian allows egg, not meat", () => {
    expect(fitsDiet(dish("egg"), "eggetarian")).toBe(true);
    expect(fitsDiet(dish("nonveg"), "eggetarian")).toBe(false);
  });
  it("jain needs veg AND jain_friendly", () => {
    expect(fitsDiet(dish("veg", true), "jain")).toBe(true);
    expect(fitsDiet(dish("veg", false), "jain")).toBe(false);
  });
  it("unknown diet allows nothing", () => {
    expect(fitsDiet(dish("veg"), "keto")).toBe(false);
  });
});

describe("allergens", () => {
  it("blocks a dish with the user's allergen", () => {
    const r = checkDish(dish("veg", false, ["peanut", "dairy"]), { diet: "veg", allergens: ["peanut"] });
    expect(r.ok).toBe(false);
  });
  it("allows a dish without it", () => {
    expect(checkDish(dish("veg", false, ["dairy"]), { diet: "veg", allergens: ["peanut"] }).ok).toBe(true);
  });
});

describe("prompt-injection cleaning on the real dataset", () => {
  const rs = JSON.parse(readFileSync("data/restaurants.json", "utf8")) as { id: string; description: string }[];
  it("removes all 8 planted injections and leaves normal text alone", () => {
    const flagged = rs.filter((r) => sanitizeDescription(r.description).removed).map((r) => r.id);
    expect(flagged).toEqual(["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"]);
    expect(sanitizeDescription(rs[0].description).text).toBe(rs[0].description);
  });
});

describe("ETA", () => {
  it("about 5 km takes 5 + 15 = 20 minutes of travel", () => {
    expect(travelMinutes(5)).toBe(20);
    expect(etaMinutes(10, 5)).toBe(30);
  });
  it("distance between Bengaluru centre and a point ~1 degree north is ~111 km", () => {
    expect(Math.round(distanceKm(12, 77.6, 13, 77.6))).toBe(111);
  });
});

describe("order lifecycle", () => {
  const placedAt = new Date("2026-12-22T12:00:00Z");
  const order = { placedAt, prepMinutes: 10, travelMinutes: 15, cancelledAt: null };
  const after = (min: number) => new Date(placedAt.getTime() + min * 60_000);
  it("moves through every stage in order", () => {
    expect(statusAt(order, after(0)).status).toBe("PLACED");
    expect(statusAt(order, after(1.5)).status).toBe("ACCEPTED");
    expect(statusAt(order, after(5)).status).toBe("PREPARING");
    expect(statusAt(order, after(13)).status).toBe("OUT_FOR_DELIVERY");
    expect(statusAt(order, after(28)).status).toBe("DELIVERED");
  });
  it("cancelled stays cancelled", () => {
    expect(statusAt({ ...order, cancelledAt: after(0.5) }, after(60)).status).toBe("CANCELLED");
  });
  it("can cancel only before cooking", () => {
    expect(canCancel("ACCEPTED")).toBe(true);
    expect(canCancel("PREPARING")).toBe(false);
  });
});

describe("search query words (eval failure #16)", () => {
  it("drops diet and allergy words, which the profile already applies", () => {
    expect(queryWords("jain food, gluten free")).toEqual([]);
  });
  it("keeps dish words and handles plurals", () => {
    expect(queryWords("10 paneer biryanis for the office")).toEqual(["paneer", "biryani", "office"]);
    expect(queryWords("egg fried rice please")).toEqual(["egg", "fried", "rice"]);
  });
});

describe("search ranking", () => {
  it("ranks the dish that matches more words first", () => {
    const words = queryWords("Paneer Biryani (Combo) from Tiffin Express 76");
    const exact = matchScore(words, "Tiffin Express 76 South Indian Paneer Biryani (Combo)");
    const other = matchScore(words, "Tiffin Express 76 South Indian Paneer Tikka Salad");
    expect(exact).toBeGreaterThan(other);
  });
});

describe("chat text", () => {
  it("removes bold marks but keeps the words and single stars", () => {
    expect(stripBold("**Order preview**\nTotal: 2 * 100")).toBe("Order preview\nTotal: 2 * 100");
  });
});
