import rawManifest from "../../public/art/manifest.json";

export type ArtManifest = {
  version: string;
  generated: string;
  compounds: Record<string, { path: string; bytes: number; pubchemCid?: number; accentFamily?: string }>;
  categories: Record<string, { path: string; bytes: number; category: string; foodIds: string[] }>;
  techniques: Record<string, { path: string; bytes: number }>;
  foods: Record<string, { path: string; bytes: number; thumbPath: string; thumbBytes: number }>;
};

export const ART_MANIFEST = rawManifest as unknown as ArtManifest;
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function slugifyCategory(cat: string): string {
  return cat
    .toLowerCase()
    .replace(/&/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const CATEGORY_BY_NAME = new Map<string, { slug: string; path: string }>();
const CATEGORY_BY_FOOD_ID = new Map<string, { slug: string; path: string }>();

for (const [slug, entry] of Object.entries(ART_MANIFEST.categories ?? {})) {
  CATEGORY_BY_NAME.set(entry.category.toLowerCase(), { slug, path: entry.path });
  CATEGORY_BY_NAME.set(slug.toLowerCase(), { slug, path: entry.path });
  for (const fid of entry.foodIds ?? []) {
    CATEGORY_BY_FOOD_ID.set(fid, { slug, path: entry.path });
  }
}

export function resolveCategorySlug(foodId: string, category?: string): { slug: string; path: string } | null {
  if (category) {
    const direct = CATEGORY_BY_NAME.get(category.toLowerCase());
    if (direct) return direct;
    const slugged = CATEGORY_BY_NAME.get(slugifyCategory(category));
    if (slugged) return slugged;
    // Fuzzy fallback for hospitality subcategories
    const low = category.toLowerCase();
    if (low.includes("wine")) return CATEGORY_BY_NAME.get("wine") ?? null;
    if (low.includes("beer")) return CATEGORY_BY_NAME.get("beer") ?? null;
    if (low.includes("spirit") || low.includes("liqueur") || low.includes("bitter") || low.includes("vermouth")) {
      return CATEGORY_BY_NAME.get("spirits-liqueurs") ?? null;
    }
    if (low.includes("non-alcoholic") || low.includes("tea") || low.includes("coffee") || low.includes("beverage")) {
      return CATEGORY_BY_NAME.get("non-alcoholic-beverages") ?? null;
    }
    if (low.includes("meat") || low.includes("seafood") || low.includes("fish") || low.includes("protein")) {
      return CATEGORY_BY_NAME.get("meats-seafood") ?? null;
    }
    if (low.includes("dairy") || low.includes("cheese") || low.includes("egg")) {
      return CATEGORY_BY_NAME.get("dairy-eggs") ?? null;
    }
  }
  return CATEGORY_BY_FOOD_ID.get(foodId) ?? null;
}

export type FoodArtResult =
  | { kind: "webp"; src: string; thumbSrc: string; fallbackCategoryPath: string | null }
  | { kind: "category-svg"; src: string; thumbSrc: string; slug: string }
  | null;

export function getFoodArt(foodId: string, category?: string): FoodArtResult {
  const cat = resolveCategorySlug(foodId, category);
  const foodEntry = ART_MANIFEST.foods?.[foodId];
  if (foodEntry) {
    return {
      kind: "webp",
      src: `${BASE_PATH}/art/${foodEntry.path}`,
      thumbSrc: `${BASE_PATH}/art/${foodEntry.thumbPath}`,
      fallbackCategoryPath: cat ? `${BASE_PATH}/art/${cat.path}` : null,
    };
  }
  if (cat) {
    const url = `${BASE_PATH}/art/${cat.path}`;
    return { kind: "category-svg", src: url, thumbSrc: url, slug: cat.slug };
  }
  return null;
}

export function getCompoundArtUrl(compoundId: string): string | null {
  const entry = ART_MANIFEST.compounds?.[compoundId];
  return entry ? `${BASE_PATH}/art/${entry.path}` : null;
}

export function getTechniqueArtUrl(techniqueId: string): string | null {
  const entry = ART_MANIFEST.techniques?.[techniqueId];
  return entry ? `${BASE_PATH}/art/${entry.path}` : null;
}
