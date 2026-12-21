import { allergenLabel, normalizeAllergen, normalizeAllergenList } from "./allergens";
import { DEFAULT_LOCALE, localePath, type Locale } from "./i18n";
import {
  localizeCompound,
  localizeFood,
  localizeNote,
  localizeTechnique,
  localizedAllergenLabel,
  localizedDietaryLabel,
  localizedFoodCategory,
  localizedFoodSubcategory,
  localizedTechniqueCategory,
  t,
} from "./localeOverlay";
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

/**
 * Fold combining diacritics on Latin letters (e.g. å/ä/ö -> a/a/o, é -> e, ñ -> n)
 * while preserving Cyrillic letters (e.g. Ukrainian ї, й, є, і, ґ) intact.
 */
export function foldLatinDiacritics(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/([a-z])[̀-ͯ]+/g, "$1")
    .normalize("NFC");
}

/**
 * Unicode-aware tokenizer supporting Latin (with diacritic folding for Swedish å/ä/ö
 * and accented culinary terms) and Cyrillic (Ukrainian).
 */
export function tokenize(text: string): string[] {
  return foldLatinDiacritics(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

export function normalizeSearchText(text: string): string {
  return tokenize(text).join(" ");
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
    const key = foldLatinDiacritics(term);
    const existing = SYNONYM_LOOKUP.get(key) ?? [];
    for (const alt of group) {
      const fAlt = foldLatinDiacritics(alt);
      if (fAlt !== key && !existing.includes(fAlt)) existing.push(fAlt);
    }
    SYNONYM_LOOKUP.set(key, existing);
  }
}
for (const [term, alts] of Object.entries(ONE_WAY_SYNONYMS)) {
  const key = foldLatinDiacritics(term);
  const existing = SYNONYM_LOOKUP.get(key) ?? [];
  for (const alt of alts) {
    const fAlt = foldLatinDiacritics(alt);
    if (fAlt !== key && !existing.includes(fAlt)) existing.push(fAlt);
  }
  SYNONYM_LOOKUP.set(key, existing);
}

export function expandQueryVariants(rawQuery: string): string[] {
  const q = foldLatinDiacritics(rawQuery.trim());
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
 * Word-boundary / token-prefix matcher with Unicode tokenization, Latin diacritic folding,
 * Cyrillic support, and everyday synonym support.
 */
export function matchesWordQuery(text: string, rawQuery: string): boolean {
  const q = foldLatinDiacritics(rawQuery.trim());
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
  const q = foldLatinDiacritics(rawQuery.trim());
  if (!q) return true;
  const variants = expandQueryVariants(q);
  return variants.some((v) => matchesEntityQueryDirect(primaryText, descriptionText, v));
}

/**
 * Unicode tokenizer that preserves Latin diacritics (e.g. Swedish å/ä/ö)
 * so exact diacritic matches ("öl") can outrank accent-folded matches ("-ol").
 */
export function tokenizeExact(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function hasLatinDiacritics(text: string): boolean {
  const nfc = text.toLowerCase().normalize("NFC");
  return nfc !== foldLatinDiacritics(nfc);
}

/**
 * Detect whether the user explicitly asked for a negated / "free-of" concept
 * (e.g. "gluten-free", "non-alcoholic", "alkoholfri", "без глютену").
 */
export function isNegatedQuery(rawQuery: string): boolean {
  const q = foldLatinDiacritics(rawQuery.trim());
  if (!q) return false;
  return (
    /(?:^|[\s-])(free|non|without|zero|decaf|utan)(?:$|[\s-])/.test(q) ||
    /(?:free|fri|fritt|fria)$/.test(q) ||
    /(?:^|\s)no\s+\p{L}/u.test(q) ||
    /(?:^|\s)без(?:\s|\p{L})/u.test(q)
  );
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\function rankSingleName(");
}

/**
 * Remove negated occurrences of the query's tokens from a text string when the
 * query itself is affirmative (not asking for "-free" / "non-" / "without" / "без").
 * Examples:
 *  - stripNegatedQueryMatches("Tamari (Gluten-Free Soy)", "gluten") -> "Tamari ( Soy)"
 *  - stripNegatedQueryMatches("Non-Alcoholic Craft IPA", "alcohol") -> " Craft IPA"
 *  - stripNegatedQueryMatches("Tamari (Gluten-Free Soy)", "soy") -> "Tamari (Gluten-Free Soy)"
 */
const LATIN_DIACRITIC_CLASS: Readonly<Record<string, string>> = {
  a: "[aàáâãäå]",
  c: "[cç]",
  e: "[eèéêë]",
  i: "[iìíîï]",
  n: "[nñ]",
  o: "[oòóôõö]",
  u: "[uùúûü]",
};

function tokenToDiacriticPattern(token: string): string {
  return [...token]
    .map((ch) => LATIN_DIACRITIC_CLASS[ch] ?? escapeRegExp(ch))
    .join("");
}

export function stripNegatedQueryMatches(text: string, rawQuery: string): string {
  if (!text || !rawQuery.trim() || isNegatedQuery(rawQuery)) return text;
  const qTokens = tokenize(rawQuery).filter((t) => t.length >= 2);
  if (!qTokens.length) return text;
  let out = text.normalize("NFC");
  for (const qt of qTokens) {
    const pat = tokenToDiacriticPattern(qt);
    const prefixRe = new RegExp(
      `(?:^|[^\\p{L}\\p{N}])(?:(?:non|no|without|zero|utan|free\\s+of)[-\\s]+${pat}\\p{L}*|без\\s+${pat}\\p{L}*|без${pat}\\p{L}*)`,
      "giu",
    );
    out = out.replace(prefixRe, " ");
    const suffixRe = new RegExp(
      `(?:^|[^\\p{L}\\p{N}])${pat}\\p{L}*(?:[-\\s]+free|[-\\s]*fri(?:tt|a)?)(?=$|[^\\p{L}\\p{N}])`,
      "giu",
    );
    out = out.replace(suffixRe, " ");
  }
  return out;
}

const ALLERGEN_QUERY_ALIASES: Readonly<Record<string, readonly string[]>> = {
  gluten: ["gluten", "глютен", "глютену", "глютеном", "глютенові"],
  soybeans: ["soy", "soya", "soybean", "soybeans", "soja", "sojabonor", "соя", "сої", "сою", "соєві"],
  milk: ["milk", "dairy", "lactose", "mjolk", "mejeri", "laktos", "молоко", "молока", "молочні", "лактоза"],
  nuts: ["nut", "nuts", "tree nut", "tree nuts", "notter", "tradnotter", "горіх", "горіхи", "горіхів"],
  peanuts: ["peanut", "peanuts", "jordnot", "jordnotter", "арахіс", "арахісу"],
  eggs: ["egg", "eggs", "agg", "яйце", "яйця", "яєць"],
  fish: ["fish", "fisk", "риба", "риби"],
  crustaceans: ["crustacean", "crustaceans", "shellfish", "kraftdjur", "skaldjur", "ракоподібні"],
  molluscs: ["mollusc", "molluscs", "mollusk", "mollusks", "shellfish", "blotdjur", "skaldjur", "молюски", "молюсків"],
  sesame: ["sesame", "sesam", "кунжут", "кунжуту"],
  celery: ["celery", "selleri", "селера", "селери"],
  mustard: ["mustard", "senap", "гірчиця", "гірчиці"],
  lupin: ["lupin", "lupine", "люпин", "люпину"],
  sulphites: ["sulphite", "sulphites", "sulfite", "sulfites", "sulfit", "sulfiter", "сульфіт", "сульфіти", "сульфітів"],
};

/**
 * Return canonical EU-14 allergen IDs that an affirmative query refers to
 * (e.g. "gluten" -> ["gluten"], "shellfish" -> ["crustaceans", "molluscs"], "глютен" -> ["gluten"]).
 */
export function matchedQueryAllergens(rawQuery: string): string[] {
  const q = foldLatinDiacritics(rawQuery.trim());
  if (!q || isNegatedQuery(q)) return [];
  const qTokens = tokenize(q);
  if (!qTokens.length) return [];
  const hits: string[] = [];
  for (const [id, aliases] of Object.entries(ALLERGEN_QUERY_ALIASES)) {
    const matched = aliases.some((alias) => {
      const a = foldLatinDiacritics(alias);
      if (q === a) return true;
      const aTokens = tokenize(a);
      return aTokens.length === qTokens.length && aTokens.every((at, idx) => at === qTokens[idx]);
    });
    if (matched) hits.push(id);
  }
  return hits;
}

function rankSingleName(nameRaw: string, idRaw: string, qRaw: string): number {
  const q = foldLatinDiacritics(qRaw.trim());
  const name = foldLatinDiacritics(nameRaw.trim());
  const id = foldLatinDiacritics(idRaw.trim());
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

function rankSingleNameExact(nameRaw: string, idRaw: string, qRaw: string): number {
  const q = qRaw.trim().toLowerCase().normalize("NFC");
  const name = nameRaw.trim().toLowerCase().normalize("NFC");
  const id = idRaw.trim().toLowerCase().normalize("NFC");
  const qTokens = tokenizeExact(q);
  const nameWords = tokenizeExact(name);

  if (name === q || id === q) return 0;
  if (name.startsWith(q + " ") || name.startsWith(q + "-") || name.startsWith(q + ",")) return 1;
  if (qTokens.length > 0 && qTokens.every((qt) => nameWords.includes(qt))) return 2;
  if (name.startsWith(q)) return 3;
  if (qTokens.length > 0 && qTokens.every((qt) => nameWords.some((w) => w.startsWith(qt)))) return 4;
  // Compound-word suffix with exact diacritic (e.g. Swedish "veteöl", "vitlök" for "öl", "lök")
  if (qTokens.length > 0 && qTokens.every((qt) => qt.length >= 2 && nameWords.some((w) => w.endsWith(qt)))) return 4.2;

  return 7;
}

function rankNameDirect(
  hit: { id: string; name: string; type: EntityType },
  q: string,
  englishName?: string,
): number {
  const rLocal = rankSingleName(hit.name, hit.id, q);
  if (!englishName || englishName === hit.name) return rLocal;
  const rEn = rankSingleName(englishName, hit.id, q);
  return Math.min(rLocal, rEn);
}

function rankNameExact(
  hit: { id: string; name: string; type: EntityType },
  rawQ: string,
  englishName?: string,
): number {
  const rLocal = rankSingleNameExact(hit.name, hit.id, rawQ);
  if (!englishName || englishName === hit.name) return rLocal;
  const rEn = rankSingleNameExact(englishName, hit.id, rawQ);
  return Math.min(rLocal, rEn);
}

/**
 * Lower score = higher rank (B3 + v1.5 diacritic-aware ranking):
 * When the query contains Latin diacritics (e.g. Swedish "öl", "blåmögelost", "lök"),
 * exact diacritic-preserved matches in name OR exact category/subtitle tokens outrank
 * accent-folded-only matches (e.g. "-ol" compounds).
 * Accent-folded queries without diacritics (e.g. "blamogelost") keep full rank 0..4.
 */
export function rankSearchHit(
  hit: { id: string; name: string; type: EntityType; subtitle?: string; sensoryTags?: string[] },
  rawQuery: string,
  extraPrimaryText?: string,
  englishName?: string,
  opts?: { matchedAllergen?: boolean },
): number {
  const trimmed = rawQuery.trim();
  const q = foldLatinDiacritics(trimmed);
  if (!q) return 10;

  const negatedQ = isNegatedQuery(trimmed);
  const posName = negatedQ ? hit.name : stripNegatedQueryMatches(hit.name, trimmed);
  const posEnName = englishName
    ? negatedQ
      ? englishName
      : stripNegatedQueryMatches(englishName, trimmed)
    : undefined;
  const posHit = posName === hit.name ? hit : { ...hit, name: posName };
  const rawNameMatched = !negatedQ && rankNameDirect(hit, q, englishName) <= 4;
  const posNameRank = rankNameDirect(posHit, q, posEnName);
  const onlyNegatedNameMatch = rawNameMatched && posNameRank > 4;

  const rawMetaBlob = [hit.subtitle ?? "", ...(hit.sensoryTags ?? []), extraPrimaryText ?? ""].join(" ");
  const metaBlob = negatedQ ? rawMetaBlob : stripNegatedQueryMatches(rawMetaBlob, trimmed);
  const matchedAllergen = Boolean(opts?.matchedAllergen);

  if (hasLatinDiacritics(trimmed)) {
    // 1. Exact diacritic-preserved match in entity name (0..4.2)
    if (!onlyNegatedNameMatch) {
      const exactName = rankNameExact(posHit, trimmed, posEnName);
      if (exactName <= 4.2) return exactName;
    }

    // 2. Exact diacritic-preserved whole-word match in category / subtitle / tags
    const qExactTokens = tokenizeExact(trimmed);
    if (qExactTokens.length > 0 && metaBlob.trim()) {
      const metaExactWords = tokenizeExact(metaBlob);
      if (qExactTokens.every((qt) => metaExactWords.includes(qt))) {
        return hit.type === "food" ? 2.2 : 2.5;
      }
      if (qExactTokens.every((qt) => metaExactWords.some((w) => w.startsWith(qt) || (qt.length >= 2 && w.endsWith(qt))))) {
        return 3.5;
      }
    }

    if (matchedAllergen) return 4.5;

    // 3. Synonym match
    const variants = expandQueryVariants(q);
    for (let i = 1; i < variants.length; i++) {
      const r = rankNameDirect(posHit, variants[i], posEnName);
      if (r <= 4) {
        return 5 + r * 0.1;
      }
    }

    // 4. Folded-only name match (e.g. "1-okten-3-ol" matching folded "ol" for "öl")
    if (!onlyNegatedNameMatch && posNameRank <= 4) {
      return 6.5 + posNameRank * 0.05;
    }

    // 5. Folded metadata match
    if (metaBlob.trim() && matchesWordQuery(metaBlob, q)) {
      return 6.9;
    }

    if (onlyNegatedNameMatch) return 8.5;

    return 7.5;
  }

  if (posNameRank <= 4) return posNameRank;

  // 4.5: Confirmed EU-14 allergen match outranks negated titles, generic metadata, and prose mentions
  if (matchedAllergen) return 4.5;

  // 5: Alias / synonym match in positive name
  const variants = expandQueryVariants(q);
  for (let i = 1; i < variants.length; i++) {
    const r = rankNameDirect(posHit, variants[i], posEnName);
    if (r <= 4) {
      return 5 + r * 0.1;
    }
  }

  // 6: Positive metadata / tag / allergen / dietary / subtitle match
  if (metaBlob.trim() && matchesWordQuery(metaBlob, q)) {
    return 6;
  }

  // 8.5: Negated-only title match (e.g. "Tamari (Gluten-Free Soy)" for "gluten")
  if (onlyNegatedNameMatch) return 8.5;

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
  locale?: Locale;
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
 * Supports B3 ranking, B4 allergen & dietary indexing + filtering, B14 bar role filtering,
 * and v1.5 Unicode + dual-language (active locale + English fallback) search.
 */
export function buildSearchHits(source: SearchCatalogSource, opts: SearchCatalogOptions): SearchHit[] {
  const locale: Locale = opts.locale ?? DEFAULT_LOCALE;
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
  const queryAllergens = q ? matchedQueryAllergens(q) : [];
  const scoredHits: Array<{ hit: SearchHit; rank: number }> = [];

  if (types.includes("food")) {
    for (const rawFood of source.listFoods({ category: opts.category, family: opts.family })) {
      if (opts.relatedType && related.foods.size && !related.foods.has(rawFood.id) && rawFood.id !== opts.relatedId) {
        continue;
      }
      if (opts.relatedType && !related.foods.size && opts.relatedType !== "food") {
        continue;
      }

      const allergens = foodAllergenIds(rawFood);
      if (excludedAllergens.length > 0 && excludedAllergens.some((ex) => allergens.includes(ex))) {
        continue;
      }

      const dietary = foodDietaryTags(rawFood);
      if (dietaryFilter && !dietary.some((tag) => tag === dietaryFilter || tag.replace(/\s+/g, "-") === dietaryFilter)) {
        continue;
      }

      const barRoles = foodBarRoles(rawFood);
      if (barRoleFilter && !barRoles.some((r) => r === barRoleFilter || r.includes(barRoleFilter))) {
        continue;
      }

      const food = localizeFood(rawFood, locale);
      const locCategory = localizedFoodCategory(rawFood.category, locale);
      const locSubcategory = localizedFoodSubcategory(rawFood.subcategory, locale);

      const allergenTerms = allergens.flatMap((id) => [
        id,
        allergenLabel(id),
        localizedAllergenLabel(id, locale),
      ]);
      const qLower = foldLatinDiacritics(q);
      const dietaryTerms = dietary
        .filter((tag) => {
          if (tag.endsWith("-free") && qLower && !qLower.includes("free") && !qLower.includes("fri") && !qLower.includes("без")) {
            return false;
          }
          return true;
        })
        .flatMap((tag) => [tag, tag.replace(/-/g, " "), localizedDietaryLabel(tag, locale)]);
      const barRoleTerms = barRoles.flatMap((r) => [r, r.replace(/-/g, " ")]);
      const extraMeta = [...allergenTerms, ...dietaryTerms, ...barRoleTerms].join(" ");
      // Index both localized fields AND English source fields so English search works on /sv/ and /uk/
      const primary = [
        food.name,
        rawFood.name,
        rawFood.id,
        locCategory,
        rawFood.category,
        locSubcategory,
        rawFood.subcategory,
        food.flavorProfile,
        rawFood.flavorProfile,
        extraMeta,
      ].join(" ");
      const desc = food.description === rawFood.description ? rawFood.description : `${food.description} ${rawFood.description}`;

      const matchedAllergen =
        queryAllergens.length > 0 && allergens.some((a) => queryAllergens.includes(a));
      if (q && !matchedAllergen && !matchesEntityQuery(primary, desc, q)) continue;

      const hit: SearchHit = {
        type: "food",
        id: rawFood.id,
        name: food.name,
        subtitle: `${locCategory} · ${food.flavorProfile}`,
        category: rawFood.category,
        familyId: source.dominantFamilyForFood(rawFood.id),
        href: localePath(locale, ENTITY_HREF.food(rawFood.id)),
      };
      scoredHits.push({
        hit,
        rank: q ? rankSearchHit(hit, q, extraMeta, rawFood.name, { matchedAllergen }) : 0,
      });
    }
  }

  if (types.includes("compound")) {
    for (const rawCompound of source.listCompounds({ family: opts.family })) {
      if (opts.relatedType && related.compounds.size && !related.compounds.has(rawCompound.id)) continue;
      if (opts.relatedType && !related.compounds.size && opts.relatedType !== "compound") continue;
      const compound = localizeCompound(rawCompound, locale);
      const rawTags = source.compoundSensoryTags(rawCompound);
      const tags = source.compoundSensoryTags(compound);
      // Wave 2: localized class/descriptors/tags indexed alongside English fallback
      const locMeta = compound === rawCompound ? "" : ` ${compound.chemicalClass} ${tags.join(" ")} ${compound.sensoryDescriptors.join(" ")}`;
      const meta = `${rawCompound.formula} ${rawCompound.casNumber} ${rawCompound.chemicalClass} ${rawTags.join(" ")} ${rawCompound.sensoryDescriptors.join(" ")}${locMeta}`;
      const blob = `${compound.name} ${rawCompound.name} ${rawCompound.id} ${meta}`;
      if (q && !matches(blob)) continue;
      const hit: SearchHit = {
        type: "compound",
        id: rawCompound.id,
        name: compound.name,
        subtitle: compound.chemicalClass,
        familyId: source.dominantFamilyForCompound(rawCompound.id),
        formula: rawCompound.formula,
        casNumber: rawCompound.casNumber,
        sensoryTags: tags,
        href: localePath(locale, ENTITY_HREF.compound(rawCompound.id)),
      };
      scoredHits.push({ hit, rank: q ? rankSearchHit(hit, q, meta, rawCompound.name) : 0 });
    }
  }

  if (types.includes("note")) {
    for (const rawNote of source.listNotes({ family: opts.family })) {
      if (opts.relatedType && related.notes.size && !related.notes.has(rawNote.id) && rawNote.parentId !== opts.relatedId) {
        continue;
      }
      if (opts.relatedType && !related.notes.size && opts.relatedType !== "note") continue;
      const note = localizeNote(rawNote, locale);
      const blob = `${note.name} ${rawNote.name} ${rawNote.id} ${note.description} ${rawNote.description}`;
      if (q && !matches(blob)) continue;
      const hit: SearchHit = {
        type: "note",
        id: rawNote.id,
        name: note.name,
        subtitle: rawNote.level === 1 ? t(locale, "note.kickerRoot") : t(locale, "note.kickerSub"),
        familyId: source.rootFamilyId(rawNote.id),
        href: localePath(locale, ENTITY_HREF.note(rawNote.id)),
      };
      scoredHits.push({ hit, rank: q ? rankSearchHit(hit, q, undefined, rawNote.name) : 0 });
    }
  }

  if (types.includes("technique")) {
    for (const rawTechnique of source.listTechniques({ category: opts.techniqueCategory })) {
      if (opts.relatedType && related.techniques.size && !related.techniques.has(rawTechnique.id)) continue;
      if (opts.relatedType && !related.techniques.size && opts.relatedType !== "technique") continue;
      const technique = localizeTechnique(rawTechnique, locale);
      const locCat = localizedTechniqueCategory(rawTechnique.category, locale);
      const blob = `${technique.name} ${rawTechnique.name} ${rawTechnique.id} ${locCat} ${rawTechnique.category} ${technique.mechanism} ${rawTechnique.mechanism} ${technique.description} ${rawTechnique.description}`;
      if (q && !matches(blob)) continue;
      const hit: SearchHit = {
        type: "technique",
        id: rawTechnique.id,
        name: technique.name,
        subtitle: locCat,
        href: localePath(locale, ENTITY_HREF.technique(rawTechnique.id)),
      };
      scoredHits.push({ hit, rank: q ? rankSearchHit(hit, q, undefined, rawTechnique.name) : 0 });
    }
  }

  if (q) {
    scoredHits.sort((a, b) => a.rank - b.rank || a.hit.name.localeCompare(b.hit.name, locale));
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
