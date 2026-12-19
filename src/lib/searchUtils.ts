import type { EntityType, FoodPairing, Source } from "./types";

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter(Boolean);
}

/**
 * Word-boundary / token-prefix matcher:
 * Every query token must match the START of at least one word in the target text
 * (or exact CAS/formula substring when the query contains digits/hyphens like a CAS number).
 * So "gin" matches "Gin", "Ginger", "Ginjo", and does NOT match "aging" or "origin".
 */
export function matchesWordQuery(text: string, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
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
 * Lower score = higher rank.
 * 0: exact name or id match
 * 1: whole-word match in name (e.g. "gin" in "Dry Gin")
 * 2: name starts with query (e.g. "gin" in "Ginger")
 * 3: word-prefix match in name (e.g. "gin" in "Junmai Ginjo Sake")
 * 4: match in subtitle/body/descriptors
 */
export function matchesEntityQuery(primaryText: string, descriptionText: string, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  if (matchesWordQuery(primaryText, q)) return true;
  if (!descriptionText) return false;
  const qTokens = tokenize(q);
  if (!qTokens.length) return true;
  const descWords = tokenize(descriptionText);
  // Require exact whole-word match in long descriptions so e.g. "gin" does not match "ginger" inside Carrot's description
  return qTokens.every((qt) => descWords.includes(qt));
}

export function rankSearchHit(hit: { id: string; name: string; type: EntityType }, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 10;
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
