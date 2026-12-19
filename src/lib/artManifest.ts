import rawManifest from "../../public/art/manifest.json";

export type ArtManifest = {
  version: string;
  generated?: string;
  compounds: Record<string, { path: string; bytes: number; pubchemCid?: number; accentFamily?: string }>;
  categories: Record<
    string,
    { path: string; bytes: number; thumbPath: string; thumbBytes: number; category: string; foodIds: string[] }
  >;
  techniques: Record<string, { path: string; bytes: number; thumbPath: string; thumbBytes: number }>;
  foods: Record<string, { path: string; bytes: number; thumbPath: string; thumbBytes: number }>;
  site?: Record<string, { path: string; bytes: number; width?: number; height?: number }>;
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

type CategoryArtEntry = { slug: string; path: string; thumbPath: string };

const CATEGORY_BY_NAME = new Map<string, CategoryArtEntry>();
const CATEGORY_BY_FOOD_ID = new Map<string, CategoryArtEntry>();

for (const [slug, entry] of Object.entries(ART_MANIFEST.categories ?? {})) {
  const item: CategoryArtEntry = { slug, path: entry.path, thumbPath: entry.thumbPath };
  CATEGORY_BY_NAME.set(entry.category.toLowerCase(), item);
  CATEGORY_BY_NAME.set(slug.toLowerCase(), item);
  for (const fid of entry.foodIds ?? []) {
    CATEGORY_BY_FOOD_ID.set(fid, item);
  }
}

export function resolveCategorySlug(foodId: string, category?: string): CategoryArtEntry | null {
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
  | { kind: "category-webp"; src: string; thumbSrc: string; slug: string }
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
    return {
      kind: "category-webp",
      src: `${BASE_PATH}/art/${cat.path}`,
      thumbSrc: `${BASE_PATH}/art/${cat.thumbPath}`,
      slug: cat.slug,
    };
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

export function getTechniqueThumbUrl(techniqueId: string): string | null {
  const entry = ART_MANIFEST.techniques?.[techniqueId];
  return entry ? `${BASE_PATH}/art/${entry.thumbPath}` : null;
}
