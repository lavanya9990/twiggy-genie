// Turns the search text into the words we match against restaurant and dish names.

// Words that describe the user's diet or allergies, or are just filler. Diet and
// allergens are applied from the profile, so these must not be matched against
// dish names. (Eval failure #16: "jain food, gluten free" matched no dish name,
// so search returned nothing although 127 safe dishes existed.)
const IGNORED_QUERY_WORDS = new Set([
  "veg", "vegetarian", "vegan", "jain", "nonveg", "non-veg", "eggetarian", "pure",
  "gluten", "dairy", "peanut", "peanuts", "nut", "nuts", "soy", "shellfish", "free", "allergy", "allergic",
  "food", "something", "anything", "order", "want", "please", "get", "some", "nice", "good", "tasty",
  "light", "lunch", "dinner", "breakfast", "snack", "meal", "spicy", "mild", "cheap", "under", "quick",
  "minutes", "arrives", "for", "two", "the", "and", "with", "without",
]);

export function queryWords(query: string | null | undefined): string[] {
  return (query ?? "").toLowerCase().split(/[^a-z-]+/)
    .filter((w) => w.length > 2 && !IGNORED_QUERY_WORDS.has(w))
    .map((w) => w.replace(/(ies)$/, "y").replace(/s$/, "")); // "biryanis" -> "biryani"
}

// How many of the search words appear in this text (restaurant name + cuisine + dish name).
// More matched words = a closer match, so "paneer biryani combo tiffin express" puts
// Tiffin Express's Paneer Biryani (Combo) first, not every dish that says "paneer".
export function matchScore(words: string[], text: string): number {
  const t = text.toLowerCase();
  return words.filter((w) => t.includes(w)).length;
}
