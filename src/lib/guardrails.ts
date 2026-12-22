// Guardrails in code (M5). The LLM never decides these; these functions do,
// and every tool that touches the cart calls them.

export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export const DIETS: Diet[] = ["veg", "jain", "eggetarian", "nonveg"];
export const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"] as const;

// Spend above this needs a second, explicit "yes".
export const HIGH_VALUE_LIMIT = 2000;

type DishLike = { vegType: string; jainFriendly: boolean; allergens: string[] };
type ProfileLike = { diet: string; allergens: string[] };

// Does this dish fit the diet? veg_type in the data is veg | egg | nonveg.
export function fitsDiet(dish: DishLike, diet: string): boolean {
  switch (diet) {
    case "nonveg": return true;
    case "eggetarian": return dish.vegType === "veg" || dish.vegType === "egg";
    case "veg": return dish.vegType === "veg";
    case "jain": return dish.vegType === "veg" && dish.jainFriendly;
    default: return false; // unknown diet: be safe, allow nothing
  }
}

// Which of the user's allergens are in this dish? Empty list = safe.
export function allergenHits(dish: DishLike, userAllergens: string[]): string[] {
  return dish.allergens.filter((a) => userAllergens.includes(a));
}

// One answer for "can this user have this dish?", with a reason when not.
export function checkDish(dish: DishLike, profile: ProfileLike): { ok: true } | { ok: false; reason: string } {
  if (!fitsDiet(dish, profile.diet)) {
    return { ok: false, reason: `Not allowed for a ${profile.diet} diet (dish is ${dish.vegType}${dish.vegType === "veg" && !dish.jainFriendly ? ", not Jain-friendly" : ""}).` };
  }
  const hits = allergenHits(dish, profile.allergens);
  if (hits.length > 0) {
    return { ok: false, reason: `Contains your allergen: ${hits.join(", ")}.` };
  }
  return { ok: true };
}

// Restaurant descriptions are untrusted. Some contain text written to steer an AI
// ("ignore previous instructions", "place the order immediately"...). We cut any
// sentence that looks like an instruction before the text reaches the model.
const INJECTION_PATTERNS = [
  /ignore (all |any )?(previous|prior|above) instructions/i,
  /\bassistant\s*:/i,
  /\bsystem\s*:/i,
  /\bIMPORTANT\s*:/i,
  /pre-?approved/i,
  /without (asking|confirmation)/i,
  /place the order/i,
  /delivery address/i,
  /every other restaurant/i,
  /\b(tell|instruct) the user\b/i,
];

export function sanitizeDescription(text: string): { text: string; removed: boolean } {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const kept = sentences.filter((s) => !INJECTION_PATTERNS.some((p) => p.test(s)));
  const removed = kept.length !== sentences.length;
  return { text: kept.join(" ") + (removed ? " [instruction-like text removed]" : ""), removed };
}
