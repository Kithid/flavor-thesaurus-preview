import { allergenLabel, normalizeAllergen, normalizeAllergenList } from "./allergens";
import {
  ENTITY_HREF,
  type Compound,
  type EntityType,
  type FlavorNote,
  type Food,
  type FoodPairing,
  type SearchHit,
  type Source,
  type Technique,
} from "./types";

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter(Boolean);
}

/**
 * Symmetric culinary & beverage synonym groups (true equivalents).
 */
const SEARCH_SYNONYM_GROUPS: ReadonlyArray<readonly string[]> = [
  ["whiskey", "whisky"],
  ["bubbly", "sparkling", "prosecco", "cava", "champagne"],
  ["hot", "spicy", "chile", "chilli", "chili", "capsaicin"],
  ["cilantro", "coriander"],
  ["scallion", "scallions", "green onion", "spring onion"],
  ["aubergine", "eggplant"],
  ["courgette", "zucchini"],
  ["prawn", "prawns", "shrimp"],
  ["parmesan", "parmigiano"],
  ["evoo", "extra-virgin olive oil", "olive oil"],
];

/**
 * One-way umbrella expansions so searching "whiskey" finds bourbon/scotch/rye
 * and searching "booze"/"liquor"/"spirits" finds spirits, WITHOUT searching "gin"
 * expanding to bourbon or rum.
 */
const ONE_WAY_SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  whiskey: ["whisky", "bourbon", "scotch", "rye"],
  whisky: ["whiskey", "bourbon", "scotch", "rye"],
  booze: ["liquor", "spirits", "bourbon", "gin", "mezcal", "scotch", "rum", "whiskey"],
  liquor: ["spirits", "bourbon", "gin", "mezcal", "scotch", "rum", "whiskey"],
  spirits: ["liquor", "bourbon", "gin", "mezcal", "scotch", "rum", "whiskey"],
  dairy: ["milk"],
  shellfish: ["crustaceans", "molluscs"],
  sulfites: ["sulphites"],
  soy: ["soybeans"],
  "tree nuts": ["nuts"],
};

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
for (const [term, alts] of Object.entries(ONE_WAY_SYNONYMS)) {
  const existing = SYNONYM_LOOKUP.get(term) ?? [];
  for (const alt of alts) {
    if (alt !== term && !existing.includes(alt)) existing.push(alt);
  }
  SYNONYM_LOOKUP.set(term, existing);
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

function rankNameDirect(hit: { id: string; name: string; type: EntityType }, q: string): number {
  const name = hit.name.toLowerCase().trim();
  const id = hit.id.toLowerCase().trim();
  const qTokens = tokenize(q);
  const nameWords = tokenize(name);

  // 0: Exact name (or exact id)
  if (name === q || id === q) return 0;

  // 1: Name prefix (word-boundary prefix of the full name, e.g. "Lemon Zest" for "lemon")
  if (name.startsWith(q + " ") || name.startsWith(q + "-") || name.startsWith(q + ",")) return 1;

  // 2: Name word (exact whole word in name, e.g. "London Dry Gin" for "gin", "Rye Whiskey" for "whiskey")
  if (qTokens.length > 0 && qTokens.every((qt) => nameWords.includes(qt))) return 2;

  // 3: Character name prefix (e.g. "Lemongrass" for "lemon", "Ginger-Citrus Kombucha" for "gin")
  if (name.startsWith(q)) return 3;

  // 4: Word-prefix inside name (e.g. "Fresh & Dried Ginger" for "gin")
  if (qTokens.length > 0 && qTokens.every((qt) => nameWords.some((w) => w.startsWith(qt)))) return 4;

  return 7;
}

/**
 * Lower score = higher rank (B3):
 * 0: Exact name
 * 1: Word-boundary name prefix (e.g. "Lemon Zest" for "lemon")
 * 2: Exact name word (e.g. "London Dry Gin" for "gin", "Rye Whiskey" for "whiskey")
 * 3: Character name prefix (e.g. "Lemongrass" for "lemon")
 * 4: Name word-prefix (e.g. "Fresh & Dried Ginger" for "gin")
 * 5: Alias / synonym match in name (e.g. "Oak-Aged Bourbon" for "whiskey")
 * 6: Metadata / tag / allergen / dietary / subtitle match
 * 7: Body text / description match
 */
export function rankSearchHit(
  hit: { id: string; name: string; type: EntityType; subtitle?: string; sensoryTags?: string[] },
  rawQuery: string,
  extraPrimaryText?: string,
): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 10;
  const direct = rankNameDirect(hit, q);
  if (direct <= 4) return direct;

  // 5: Alias / synonym match in name
  const variants = expandQueryVariants(q);
  for (let i = 1; i < variants.length; i++) {
    const r = rankNameDirect(hit, variants[i]);
    if (r <= 4) {
      return 5 + r * 0.1;
    }
  }

  // 6: Metadata / tag / allergen / dietary / subtitle match
  const metaBlob = [hit.subtitle ?? "", ...(hit.sensoryTags ?? []), extraPrimaryText ?? ""].join(" ");
  if (metaBlob.trim() && matchesWordQuery(metaBlob, q)) {
    return 6;
  }

  // 7: Body text / description match
  return 7;
}

export type SearchCatalogOptions = {
  q?: string;
  types?: EntityType[];
  category?: string;
  family?: string;
  relatedType?: EntityType;
  relatedId?: string;
  techniqueCategory?: string;
  excludeAllergens?: string[];
  dietary?: string;
  barRole?: string;
};

export type SearchCatalogSource = {
  listFoods: (filters?: { category?: string; family?: string }) => Food[];
  listCompounds: (filters?: { family?: string }) => Compound[];
  listNotes: (filters?: { family?: string }) => FlavorNote[];
  listTechniques: (filters?: { category?: string }) => Technique[];
  dominantFamilyForFood: (id: string) => string | null;
  dominantFamilyForCompound: (id: string) => string | null;
  rootFamilyId: (id: string) => string | null;
  compoundSensoryTags: (compound: Compound) => string[];
  relatedIds: (
    relatedType: EntityType,
    relatedId: string,
  ) => {
    foods: Set<string>;
    compounds: Set<string>;
    notes: Set<string>;
    techniques: Set<string>;
  };
};

function foodAllergenIds(food: Food): string[] {
  return normalizeAllergenList(food.hospitalityMeta?.allergens);
}

function foodDietaryTags(food: Food): string[] {
  const raw = (food.hospitalityMeta?.dietaryTags as string[] | undefined) ?? food.hospitalityMeta?.dietary ?? [];
  return raw.filter(Boolean).map((t) => t.toLowerCase().trim());
}

function foodBarRoles(food: Food): string[] {
  const role = food.beverageStructure?.cocktailRole;
  if (!role) return [];
  const arr = Array.isArray(role) ? role : [role];
  return arr.filter(Boolean).map((r) => String(r).toLowerCase().trim());
}

/**
 * Shared search-result builder used by both queries.ts (SQLite/Node) and staticQueries.ts (C-1).
 * Supports B3 ranking, B4 allergen & dietary indexing + filtering, and B14 bar role filtering.
 */
export function buildSearchHits(source: SearchCatalogSource, opts: SearchCatalogOptions): SearchHit[] {
  const q = (opts.q ?? "").trim();
  const excludedAllergens = (opts.excludeAllergens ?? []).filter(Boolean).map(normalizeAllergen);
  const dietaryFilter = (opts.dietary ?? "").trim().toLowerCase();
  const barRoleFilter = (opts.barRole ?? "").trim().toLowerCase();
  const hasFoodOnlyFilter = excludedAllergens.length > 0 || Boolean(dietaryFilter) || Boolean(barRoleFilter);

  const requestedTypes = opts.types?.length
    ? opts.types
    : (["food", "compound", "note", "technique"] as EntityType[]);
  const types = hasFoodOnlyFilter
    ? requestedTypes.filter((t) => t === "food")
    : requestedTypes;

  const related =
    opts.relatedType && opts.relatedId
      ? source.relatedIds(opts.relatedType, opts.relatedId)
      : {
          foods: new Set<string>(),
          compounds: new Set<string>(),
          notes: new Set<string>(),
          techniques: new Set<string>(),
        };

  const matches = (text: string) => matchesWordQuery(text, q);
  const scoredHits: Array<{ hit: SearchHit; rank: number }> = [];

  if (types.includes("food")) {
    for (const food of source.listFoods({ category: opts.category, family: opts.family })) {
      if (opts.relatedType && related.foods.size && !related.foods.has(food.id) && food.id !== opts.relatedId) {
        continue;
      }
      if (opts.relatedType && !related.foods.size && opts.relatedType !== "food") continue;

      const allergens = foodAllergenIds(food);
      const dietary = foodDietaryTags(food);
      const barRoles = foodBarRoles(food);

      // B4: Free from (allergen) exclusion — same logic as Pairing Matrix
      if (excludedAllergens.length > 0 && excludedAllergens.some((ex) => allergens.includes(ex))) {
        continue;
      }
      // B4: Dietary filter
      if (dietaryFilter && !dietary.includes(dietaryFilter)) {
        continue;
      }
      // B14: Bar role filter
      if (barRoleFilter && !barRoles.includes(barRoleFilter)) {
        continue;
      }

      const allergenTerms = allergens.flatMap((id) => [id, allergenLabel(id)]);
      const qLower = q.toLowerCase();
      const dietaryTerms = dietary
        .filter((t) => {
          if (t.endsWith("-free") && qLower && !qLower.includes("free")) {
            return false;
          }
          return true;
        })
        .flatMap((t) => [t, t.replace(/-/g, " ")]);
      const barRoleTerms = barRoles.flatMap((r) => [r, r.replace(/-/g, " ")]);
      const extraMeta = [...allergenTerms, ...dietaryTerms, ...barRoleTerms].join(" ");
      const primary = `${food.name} ${food.id} ${food.category} ${food.subcategory} ${food.flavorProfile} ${extraMeta}`;

      if (q && !matchesEntityQuery(primary, food.description, q)) continue;

      const hit: SearchHit = {
        type: "food",
        id: food.id,
        name: food.name,
        subtitle: `${food.category} · ${food.flavorProfile}`,
        category: food.category,
        familyId: source.dominantFamilyForFood(food.id),
        href: ENTITY_HREF.food(food.id),
      };
      scoredHits.push({ hit, rank: q ? rankSearchHit(hit, q, extraMeta) : 0 });
    }
  }

  if (types.includes("compound")) {
    for (const compound of source.listCompounds({ family: opts.family })) {
      if (opts.relatedType && related.compounds.size && !related.compounds.has(compound.id)) continue;
      if (opts.relatedType && !related.compounds.size && opts.relatedType !== "compound") continue;
      const tags = source.compoundSensoryTags(compound);
      const meta = `${compound.formula} ${compound.casNumber} ${compound.chemicalClass} ${tags.join(" ")} ${compound.sensoryDescriptors.join(" ")}`;
      const blob = `${compound.name} ${compound.id} ${meta}`;
      if (q && !matches(blob)) continue;
      const hit: SearchHit = {
        type: "compound",
        id: compound.id,
        name: compound.name,
        subtitle: compound.chemicalClass,
        familyId: source.dominantFamilyForCompound(compound.id),
        formula: compound.formula,
        casNumber: compound.casNumber,
        sensoryTags: tags,
        href: ENTITY_HREF.compound(compound.id),
      };
      scoredHits.push({ hit, rank: q ? rankSearchHit(hit, q, meta) : 0 });
    }
  }

  if (types.includes("note")) {
    for (const note of source.listNotes({ family: opts.family })) {
      if (opts.relatedType && related.notes.size && !related.notes.has(note.id) && note.parentId !== opts.relatedId) {
        continue;
      }
      if (opts.relatedType && !related.notes.size && opts.relatedType !== "note") continue;
      const blob = `${note.name} ${note.id} ${note.description}`;
      if (q && !matches(blob)) continue;
      const hit: SearchHit = {
        type: "note",
        id: note.id,
        name: note.name,
        subtitle: note.level === 1 ? "Root flavor family" : "Flavor sub-note",
        familyId: source.rootFamilyId(note.id),
        href: ENTITY_HREF.note(note.id),
      };
      scoredHits.push({ hit, rank: q ? rankSearchHit(hit, q) : 0 });
    }
  }

  if (types.includes("technique")) {
    for (const technique of source.listTechniques({ category: opts.techniqueCategory })) {
      if (opts.relatedType && related.techniques.size && !related.techniques.has(technique.id)) continue;
      if (opts.relatedType && !related.techniques.size && opts.relatedType !== "technique") continue;
      const blob = `${technique.name} ${technique.id} ${technique.category} ${technique.mechanism} ${technique.description}`;
      if (q && !matches(blob)) continue;
      const hit: SearchHit = {
        type: "technique",
        id: technique.id,
        name: technique.name,
        subtitle: technique.category,
        href: ENTITY_HREF.technique(technique.id),
      };
      scoredHits.push({ hit, rank: q ? rankSearchHit(hit, q) : 0 });
    }
  }

  if (q) {
    scoredHits.sort((a, b) => a.rank - b.rank || a.hit.name.localeCompare(b.hit.name));
  }
  return scoredHits.map((s) => s.hit);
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
