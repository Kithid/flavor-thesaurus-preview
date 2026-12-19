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
    drinkIds: ["sauvignon-blanc", "pinot-noir", "brut-champagne", "cabernet-sauvignon", "dry-riesling", "fino-sherry", "syrah"],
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

export type AsymmetricPreset = {
  label: string;
  rowLabel: string;
  colLabel: string;
  rowIds: string[];
  colIds: string[];
};

export function asymmetricMatrixPresets(getFoods: () => Food[]): Record<string, AsymmetricPreset> {
  const foods = getFoods();
  const byId = new Set(foods.map((f) => f.id));
  const pick = (ids: string[]) => ids.filter((id) => byId.has(id));

  const fallbackByCategory = (cats: string[], limit: number) =>
    foods.filter((f) => cats.includes(f.category)).slice(0, limit).map((f) => f.id);

  const dishes = pick([
    "oyster", "sea-scallop", "salmon", "roasted-beef", "duck-breast", "lamb",
    "asparagus", "parmigiano-reggiano", "blue-cheese", "dark-chocolate",
  ]);
  const wines = pick([
    "cabernet-sauvignon", "nebbiolo-barolo", "pinot-noir", "syrah",
    "sauvignon-blanc", "oaked-chardonnay", "dry-riesling", "brut-champagne", "chablis", "sauternes",
  ]);

  const spirits = pick([
    "bourbon", "rye-whiskey", "london-dry-gin", "tequila-blanco",
    "espadin-mezcal", "aged-dark-rum", "cognac", "peated-islay-scotch",
  ]);
  const modifiers = pick([
    "sweet-vermouth", "dry-vermouth", "red-bitter-aperitivo", "aperol",
    "amaro-averna", "aromatic-bitters", "triple-sec", "maraschino-liqueur",
    "lime", "lemon", "grapefruit", "ginger", "honey",
  ]);

  const cocktailBases = pick([
    "london-dry-gin", "bourbon", "rye-whiskey", "tequila-blanco",
    "espadin-mezcal", "aged-dark-rum", "white-rum", "cognac",
  ]);
  const cocktailAccents = pick([
    "sweet-vermouth", "dry-vermouth", "red-bitter-aperitivo", "aromatic-bitters",
    "triple-sec", "maraschino-liqueur", "lime", "lemon", "mint", "ginger",
  ]);

  const tableFoods = pick([
    "oyster", "sea-scallop", "parmigiano-reggiano", "blue-cheese", "goat-cheese",
    "salmon", "roasted-beef", "duck-breast", "lamb", "asparagus", "dark-chocolate",
  ]);
  const tableWines = pick([
    "brut-champagne", "chablis", "sauvignon-blanc", "oaked-chardonnay", "dry-riesling",
    "pinot-noir", "cabernet-sauvignon", "nebbiolo-barolo", "syrah", "sauternes", "tawny-port",
  ]);

  return {
    "dishes-x-wines": {
      label: "Menu Dishes × BTG Wines",
      rowLabel: "Menu dishes",
      colLabel: "BTG wines",
      rowIds: (dishes.length >= 3 ? dishes : fallbackByCategory(["Meats & Seafood", "Vegetables", "Dairy & Eggs"], 8)).slice(0, 8),
      colIds: (wines.length >= 3 ? wines : fallbackByCategory(["Wine"], 7)).slice(0, 7),
    },
    "spirits-x-modifiers": {
      label: "Base Spirits × Modifiers",
      rowLabel: "Base spirits",
      colLabel: "Modifiers & citrus",
      rowIds: (spirits.length >= 3 ? spirits : fallbackByCategory(["Spirits & Liqueurs"], 6)).slice(0, 6),
      colIds: (modifiers.length >= 3 ? modifiers : fallbackByCategory(["Spirits & Liqueurs", "Fruits"], 8)).slice(0, 8),
    },
    "cocktail-classics": {
      label: "Cocktail Classics",
      rowLabel: "Spirits",
      colLabel: "Vermouths, bitters & citrus",
      rowIds: (cocktailBases.length >= 3 ? cocktailBases : fallbackByCategory(["Spirits & Liqueurs"], 6)).slice(0, 6),
      colIds: (cocktailAccents.length >= 3 ? cocktailAccents : fallbackByCategory(["Fruits", "Herbs", "Spirits & Liqueurs"], 8)).slice(0, 8),
    },
    "wine-and-table": {
      label: "Wine & Table",
      rowLabel: "Cheese, raw bar & mains",
      colLabel: "Wines",
      rowIds: (tableFoods.length >= 3 ? tableFoods : fallbackByCategory(["Dairy & Eggs", "Meats & Seafood"], 8)).slice(0, 8),
      colIds: (tableWines.length >= 3 ? tableWines : fallbackByCategory(["Wine"], 7)).slice(0, 7),
    },
  };
}
