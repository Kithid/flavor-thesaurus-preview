import type { EntityType, FoodPairing, Source } from "./types";

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter(Boolean);
}

/**
 * Everyday culinary & beverage synonym map so first-time users searching
 * "whiskey", "bubbly", "spicy", "cilantro", "aubergine", etc. find matching entries.
 */
const SEARCH_SYNONYM_GROUPS: ReadonlyArray<readonly string[]> = [
  ["whiskey", "whisky", "bourbon", "scotch", "rye"],
  ["bubbly", "sparkling", "prosecco", "cava", "champagne"],
  ["hot", "spicy", "chile", "chilli", "chili", "capsaicin"],
  ["booze", "liquor", "spirits", "bourbon", "gin", "mezcal", "scotch", "rum"],
  ["cilantro", "coriander"],
  ["scallion", "scallions", "green onion", "spring onion"],
  ["aubergine", "eggplant"],
  ["courgette", "zucchini"],
  ["prawn", "prawns", "shrimp"],
  ["parmesan", "parmigiano"],
  ["evoo", "extra-virgin olive oil", "olive oil"],
];

const SYNONYM_LOOKUP = new Map<string, string[]>();
for (const group of SEARCH_SYNONYM_GROUPS) {
  for (const term of group) {
    const existing = SYNONYM_LOOKUP.get(term) ?? [];
    for (const alt of group) {
      if (alt !== term && !existing.includes(alt)) existing.push(alt);
    }
    SYNONYM_LOOKUP.set(term, existing);
  }
}

export function expandQueryVariants(rawQuery: string): string[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const variants = new Set<string>([q]);

  // Direct phrase match (e.g. "whiskey", "green onion", "evoo")
  const directAlts = SYNONYM_LOOKUP.get(q);
  if (directAlts) {
    for (const alt of directAlts) variants.add(alt);
  }

  // Single-token expansion inside multi-word queries (e.g. "smoky whiskey" -> "smoky bourbon", "smoky scotch")
  const tokens = tokenize(q);
  if (tokens.length > 1) {
    for (let i = 0; i < tokens.length; i++) {
      const alts = SYNONYM_LOOKUP.get(tokens[i]);
      if (!alts) continue;
      for (const alt of alts) {
        const replaced = [...tokens];
        replaced[i] = alt;
        variants.add(replaced.join(" "));
      }
    }
  }

  return [...variants];
}

function matchesWordQueryDirect(text: string, q: string): boolean {
  if (!q) return true;
  // Allow exact CAS-style queries (digits + hyphen, e.g. "78-70-6") or chemical formulas
  if (/^[0-9-]+$/.test(q) && q.includes("-")) {
    return text.toLowerCase().includes(q);
  }
  const qTokens = tokenize(q);
  if (!qTokens.length) return true;
  const words = tokenize(text);
  return qTokens.every((qt) => words.some((w) => w.startsWith(qt)));
}

/**
 * Word-boundary / token-prefix matcher with everyday synonym support:
 * Every query token must match the START of at least one word in the target text
 * (or exact CAS/formula substring when the query contains digits/hyphens like a CAS number).
 * So "gin" matches "Gin", "Ginger", "Ginjo", and does NOT match "aging" or "origin".
 */
export function matchesWordQuery(text: string, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const variants = expandQueryVariants(q);
  return variants.some((v) => matchesWordQueryDirect(text, v));
}

function matchesEntityQueryDirect(primaryText: string, descriptionText: string, q: string): boolean {
  if (!q) return true;
  if (matchesWordQueryDirect(primaryText, q)) return true;
  if (!descriptionText) return false;
  const qTokens = tokenize(q);
  if (!qTokens.length) return true;
  const descWords = tokenize(descriptionText);
  // Require exact whole-word match in long descriptions so e.g. "gin" does not match "ginger" inside Carrot's description
  return qTokens.every((qt) => descWords.includes(qt));
}

export function matchesEntityQuery(primaryText: string, descriptionText: string, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const variants = expandQueryVariants(q);
  return variants.some((v) => matchesEntityQueryDirect(primaryText, descriptionText, v));
}

function rankDirect(hit: { id: string; name: string; type: EntityType }, q: string): number {
  const name = hit.name.toLowerCase();
  const id = hit.id.toLowerCase();
  if (name === q || id === q) return 0;

  const qTokens = tokenize(q);
  const nameWords = tokenize(name);
  if (qTokens.length > 0 && qTokens.every((qt) => nameWords.includes(qt))) return 1;
  if (name.startsWith(q)) return 2;
  if (qTokens.length > 0 && qTokens.every((qt) => nameWords.some((w) => w.startsWith(qt)))) return 3;
  return 4;
}

/**
 * Lower score = higher rank.
 * Direct matches rank 0..4; synonym-expanded matches rank 1.5..5.5 so exact matches win
 * while synonym matches in names (e.g. "Oak-Aged Bourbon" for "whiskey") still rank above description-only hits.
 */
export function rankSearchHit(hit: { id: string; name: string; type: EntityType }, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 10;
  const direct = rankDirect(hit, q);
  if (direct < 4) return direct;

  const variants = expandQueryVariants(q);
  let best = direct;
  for (let i = 1; i < variants.length; i++) {
    const r = rankDirect(hit, variants[i]);
    if (r < 4) {
      best = Math.min(best, r + 0.5);
    }
  }
  return best;
}

const BEVERAGE_CATEGORIES = new Set([
  "wine",
  "beer",
  "spirits & liqueurs",
  "non-alcoholic beverages",
  "beverages & aromatics",
]);

function isBeverageFood(food: { category?: string; subcategory?: string } | null | undefined): boolean {
  if (!food) return false;
  const cat = (food.category ?? "").toLowerCase();
  if (BEVERAGE_CATEGORIES.has(cat)) return true;
  return /wine|beer|spirit|liqueur|beverage/i.test(cat);
}

function isSavoryProteinFood(food: { category?: string; subcategory?: string } | null | undefined): boolean {
  if (!food) return false;
  const cat = (food.category ?? "").toLowerCase();
  const sub = (food.subcategory ?? "").toLowerCase();
  if (cat.includes("meat") || cat.includes("seafood")) return true;
  return /fish|shellfish|beef|pork|lamb|poultry|oyster|anchovy|salmon|duck|bacon/i.test(sub);
}

function isBarFriendlyFood(food: { category?: string; subcategory?: string } | null | undefined): boolean {
  if (!food) return false;
  if (isBeverageFood(food)) return true;
  const cat = (food.category ?? "").toLowerCase();
  const sub = (food.subcategory ?? "").toLowerCase();
  if (
    cat === "fruits" ||
    cat === "herbs" ||
    cat === "spices" ||
    cat === "sweets & chocolates"
  ) {
    return true;
  }
  return /citrus|botanical|aromatic|sweetener|honey|syrup|floral|bitters|tea|coffee/i.test(sub);
}

/**
 * Context-aware score adjustment for Compare View bridge suggestions:
 * When comparing beverages (or a beverage + non-protein mixer like Yuzu × Peated Islay Scotch),
 * boost bar/botanical/citrus/herb/spice/sweetener bridges and penalize savory meat/seafood proteins
 * so Salmon isn't suggested to bridge a cocktail or spirit comparison.
 */
export function bridgeContextAdjustment(
  foodA: { category?: string; subcategory?: string } | null | undefined,
  foodB: { category?: string; subcategory?: string } | null | undefined,
  candidate: { category?: string; subcategory?: string },
): number {
  const bevA = isBeverageFood(foodA);
  const bevB = isBeverageFood(foodB);
  const proteinA = isSavoryProteinFood(foodA);
  const proteinB = isSavoryProteinFood(foodB);
  const beverageContext = (bevA && bevB) || ((bevA || bevB) && !proteinA && !proteinB);
  if (!beverageContext) return 0;
  if (isSavoryProteinFood(candidate)) return -80;
  if (isBarFriendlyFood(candidate)) return 18;
  return 0;
}

/**
 * Combined culinary + molecular affinity score (0-100) for the Pairing Matrix.
 * Ensures curated culinary pairings (e.g. Oregano x Ripe Tomato, EVOO x Garlic)
 * never read 0 even when shared volatile compound count is small.
 */
export function computeMatrixAffinity(
  sharedCount: number,
  pairing: Pick<FoodPairing, "pairingType" | "affinityScore"> | null | undefined,
): number {
  if (pairing) {
    if (typeof pairing.affinityScore === "number" && Number.isFinite(pairing.affinityScore)) {
      return Math.max(0, Math.min(100, Math.round(pairing.affinityScore)));
    }
    const base =
      pairing.pairingType === "harmonic"
        ? 78
        : pairing.pairingType === "contrasting"
          ? 74
          : 72;
    return Math.min(98, base + Math.min(20, sharedCount * 5));
  }
  if (sharedCount <= 0) return 0;
  return Math.min(82, Math.round(22 + sharedCount * 15));
}

export function compoundSectionHeading(category: string, subcategory = ""): string {
  const cat = category.toLowerCase();
  const sub = subcategory.toLowerCase();
  const both = cat + " " + sub;
  if (cat.includes("non-alcoholic")) {
    if (/coffee|\btea\b|matcha|espresso|cocoa|tisane/.test(sub) && !/kombucha|fermented tea/.test(sub + " " + both)) return "Molecules in the cup";
    return "Molecules in the glass";
  }
  if (cat === "wine" || cat === "wines") return "Molecules in the glass";
  if (cat === "beer" || cat === "beers") return "Molecules in the brew";
  if (cat.includes("spirit") || cat.includes("liqueur")) return "Molecules in the spirit";
  if (/non-alcoholic|coffee|caffeinated|\btea|matcha|kombucha|verjus|infusion|tisane|cocoa drink|soda|juice/.test(both)) {
    return "Molecules in the cup";
  }
  if (/\bwines?\b|champagne|sparkling|sherry|\bport\b/.test(both)) return "Molecules in the glass";
  if (/\bbeers?\b|\bales?\b|lager|stout|cider/.test(both)) return "Molecules in the brew";
  if (/spirit|liqueur|liquor|whiske?y|\bgin\b|\brum\b|tequila|mezcal|brandy|vermouth|bitters|amaro/.test(both)) {
    return "Molecules in the spirit";
  }
  if (sub.includes("cacao") || sub.includes("chocolate")) return "Molecules in the roast & cacao";
  if (cat.includes("ferment") || cat.includes("condiment") || sub.includes("fermented")) return "Molecules in the ferment";
  if (cat.includes("spice")) return "Molecules in the spice";
  if (cat.includes("herb")) return "Molecules in the herb";
  if (cat.includes("dairy")) return "Molecules in the dairy";
  if (cat.includes("fruit")) return "Molecules in the fruit";
  if (cat.includes("vegetable")) return "Molecules in the vegetable";
  if (cat.includes("oil") || cat.includes("fat")) return "Molecules in the oil";
  if (cat.includes("nut") || cat.includes("seed")) return "Molecules in the kernel & seed";
  if (cat.includes("grain") || cat.includes("legume")) return "Molecules in the grain";
  if (cat.includes("meat") || cat.includes("seafood")) return "Molecules in the cut & catch";
  return "Key aromatic compounds";
}

export function collectUniqueSources(sources: Array<Source | null | undefined>): Source[] {
  const seen = new Map<string, Source>();
  for (const s of sources) {
    if (!s || (!s.name && !s.url)) continue;
    const key = `${(s.name ?? "").trim().toLowerCase()}|${(s.url ?? "").trim().toLowerCase()}`;
    if (!seen.has(key)) seen.set(key, s);
  }
  return [...seen.values()];
}
