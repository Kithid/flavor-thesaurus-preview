import type { Food } from "./types";

type PresetSpec = {
  label: string;
  /** Preferred beverage ids (first match wins), plus a regex over category/subcategory/name to discover new ones. */
  drinkIds: string[];
  drinkMatch: RegExp;
  drinkMax: number;
  /** Partner foods (table or bar cart). */
  partnerIds: string[];
  partnerMax: number;
};

const SPECS: Record<string, PresetSpec> = {
  wine: {
    label: "Wine & table",
    drinkIds: ["sauvignon-blanc", "pinot-noir", "brut-champagne", "cabernet-sauvignon", "dry-riesling", "fino-sherry", "red-wine"],
    drinkMatch: /\b(wines?|champagne|sparkling|sherry|port|ros[eé])\b/i,
    drinkMax: 4,
    partnerIds: [
      "parmigiano-reggiano", "roasted-beef", "lamb", "oyster", "salmon", "goat-cheese", "blue-cheese",
      "shiitake-mushroom", "dark-chocolate", "fig",
    ],
    partnerMax: 5,
  },
  cocktail: {
    label: "Cocktail & bar cart",
    drinkIds: ["london-dry-gin", "bourbon", "espadin-mezcal", "sweet-vermouth", "red-bitter-aperitivo", "aged-dark-rum", "peated-islay-scotch"],
    drinkMatch: /\b(spirits?|liqueurs?|liquors?|whiske?y|gin|rum|tequila|mezcal|vermouth|bitters|aperitif|amaro|brandy|cognac)\b/i,
    drinkMax: 4,
    partnerIds: ["lime", "lemon", "orange", "aromatic-bitters", "quinine-tonic-water", "mint", "ginger", "grapefruit", "maple-syrup", "honey"],
    partnerMax: 5,
  },
};

function resolve(foods: Food[], spec: PresetSpec): string[] {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const drinks: string[] = [];
  for (const id of spec.drinkIds) {
    if (drinks.length >= spec.drinkMax) break;
    if (byId.has(id)) drinks.push(id);
  }
  for (const f of foods) {
    if (drinks.length >= spec.drinkMax) break;
    if (drinks.includes(f.id)) continue;
    if (spec.drinkMatch.test(`${f.category} ${f.subcategory}`)) drinks.push(f.id);
  }
  const partners = spec.partnerIds.filter((id) => byId.has(id) && !drinks.includes(id)).slice(0, spec.partnerMax);
  return [...drinks, ...partners];
}

/** Beverage matrix presets whose food ids resolve lazily against the live dataset. */
export function beveragePresets(getFoods: () => Food[]): Record<string, { label: string; foodIds: string[] }> {
  const out: Record<string, { label: string; foodIds: string[] }> = {};
  for (const [key, spec] of Object.entries(SPECS)) {
    let cache: string[] | null = null;
    Object.defineProperty(out, key, {
      enumerable: true,
      value: {
        label: spec.label,
        get foodIds() {
          if (!cache) cache = resolve(getFoods(), spec);
          return cache;
        },
      },
    });
  }
  return out;
}
