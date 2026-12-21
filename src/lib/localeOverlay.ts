import uiEnJson from "../../locales/ui/en.json";
import uiSvJson from "../../locales/ui/sv.json";
import uiUkJson from "../../locales/ui/uk.json";
import dataSvJson from "../../locales/data/sv.json";
import dataUkJson from "../../locales/data/uk.json";
import { allergenLabel } from "./allergens";
import { FAMILIES, isFamilyId } from "./families";
import type { Locale } from "./i18n";
import type { AvoidPairing, Compound, FlavorNote, Food, Technique } from "./types";

export type OverlayEntry = {
  text: string;
  srcHash: string;
  status?: "draft" | "reviewed" | "approved";
  reviewNote?: string;
};

type UiOverlayFile = {
  schemaVersion?: string;
  locale?: string;
  hashAlgorithm?: string;
  strings?: Record<string, OverlayEntry>;
};

type DataOverlayFile = {
  schemaVersion?: string;
  locale?: string;
  baseDatasetVersion?: string;
  hashAlgorithm?: string;
  wave?: number;
  taxonomies?: {
    allergens?: Record<string, OverlayEntry>;
    dietaryTags?: Record<string, OverlayEntry>;
    foodCategories?: Record<string, OverlayEntry>;
    foodSubcategories?: Record<string, OverlayEntry>;
    flavorFamilies?: Record<string, OverlayEntry>;
    techniqueCategories?: Record<string, OverlayEntry>;
    // Wave 2: deduplicated compound descriptor/tag vocab keyed by the exact English string
    sensoryDescriptors?: Record<string, OverlayEntry>;
    sensoryTags?: Record<string, OverlayEntry>;
  };
  foods?: Record<string, FoodOverlay>;
  compounds?: Record<string, CompoundOverlay>;
  flavorNotes?: Record<string, Record<string, OverlayEntry>>;
  techniques?: Record<string, TechniqueOverlay>;
  avoidPairings?: Record<string, Record<string, OverlayEntry>>;
  // Wave 2 relationship prose, keyed "<leftId>|<rightId>" exactly as stored in seed-data.json
  foodCompounds?: Record<string, { note?: OverlayEntry }>;
  foodTechniques?: Record<string, { effect?: OverlayEntry }>;
  foodPairings?: Record<string, { rationale?: OverlayEntry }>;
};

type FoodOverlay = {
  name?: OverlayEntry;
  dosageGuidance?: OverlayEntry;
  description?: OverlayEntry;
  flavorProfile?: OverlayEntry;
  culinaryStructure?: { texture?: OverlayEntry };
  persistenceCurve?: { note?: OverlayEntry };
  // keyed by the exact English substitutions[].substitute label (unique per food)
  substitutions?: Record<string, { substitute?: OverlayEntry; note?: OverlayEntry }>;
};

type CompoundOverlay = {
  name?: OverlayEntry;
  chemicalClass?: OverlayEntry;
  solubility?: { note?: OverlayEntry };
  volatility?: { heatNote?: OverlayEntry };
  odorThreshold?: { note?: OverlayEntry };
  persistenceCurve?: { note?: OverlayEntry };
  // keyed by receptor code (unique per compound in v1.4.1), e.g. "OR", "TRPV1"
  receptors?: Record<string, { sensation?: OverlayEntry; note?: OverlayEntry }>;
};

type TechniqueOverlay = {
  name?: OverlayEntry;
  description?: OverlayEntry;
  mechanism?: OverlayEntry;
  parameters?: {
    temp?: OverlayEntry;
    time?: OverlayEntry;
    phOrSalinity?: OverlayEntry;
    thermalMode?: OverlayEntry;
    solventOrMedium?: OverlayEntry;
  };
};

const EN_STRINGS: Record<string, string> = (uiEnJson as { strings?: Record<string, string> }).strings ?? {};
const UI_OVERLAYS: Record<Exclude<Locale, "en">, UiOverlayFile> = {
  sv: (uiSvJson ?? {}) as UiOverlayFile,
  uk: (uiUkJson ?? {}) as UiOverlayFile,
};
const DATA_OVERLAYS: Record<Exclude<Locale, "en">, DataOverlayFile> = {
  sv: (dataSvJson ?? {}) as DataOverlayFile,
  uk: (dataUkJson ?? {}) as DataOverlayFile,
};

const SHA1_CACHE = new Map<string, string>();

/**
 * Pure-TS SHA-1 over exact UTF-8 bytes (matches Node crypto.createHash('sha1')
 * and Python hashlib.sha1(s.encode('utf-8')).hexdigest() byte-for-byte).
 * Client-safe so staticQueries and browser components can validate srcHash.
 */
export function sha1Hex(input: string): string {
  const cached = SHA1_CACHE.get(input);
  if (cached) return cached;

  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Int32Array(80);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getInt32(offset + i * 4, false);
    }
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (x << 1) | (x >>> 31);
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let i = 0; i < 80; i++) {
      let f: number;
      let k: number;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = temp;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }

  const hex = [h0, h1, h2, h3, h4]
    .map((n) => (n >>> 0).toString(16).padStart(8, "0"))
    .join("");
  if (SHA1_CACHE.size < 15000) SHA1_CACHE.set(input, hex);
  return hex;
}

/**
 * Resolve an overlay entry against the exact English source string per Researcher's
 * fallback contract (v1.5-localization-schema.md §6):
 * Use entry.text ONLY when present, non-blank, and entry.srcHash === sha1(english).
 */
export function resolveOverlay(
  entry: OverlayEntry | undefined | null,
  englishSource: string,
): string {
  if (!entry || typeof entry.text !== "string") return englishSource;
  if (entry.text.trim() === "") return englishSource;
  if (typeof entry.srcHash !== "string" || entry.srcHash.length !== 40) return englishSource;
  if (entry.srcHash !== sha1Hex(englishSource)) return englishSource;
  return entry.text;
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (_, k) =>
    params[k] !== undefined ? String(params[k]) : `{${k}}`,
  );
}

/**
 * Look up a localized UI string with automatic English fallback.
 * Keys starting with "brand." are always locked to English.
 */
export function t(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>,
  fallback?: string,
): string {
  const en = EN_STRINGS[key] ?? fallback ?? "";
  if (!en) return fallback ?? "";
  if (locale === "en" || key.startsWith("brand.")) {
    return interpolate(en, params);
  }
  const overlay = UI_OVERLAYS[locale]?.strings?.[key];
  return interpolate(resolveOverlay(overlay, en), params);
}

function dataOverlayFor(locale: Locale): DataOverlayFile | null {
  if (locale === "en") return null;
  return DATA_OVERLAYS[locale] ?? null;
}

/**
 * Test-only hook: swap a locale's data overlay (pass null to restore the bundled file).
 * Not used by the app; lets unit tests mock Wave 2 entries without touching locales/data/*.json.
 */
const BUNDLED_DATA_OVERLAYS = { ...DATA_OVERLAYS };
export function __setDataOverlayForTests(locale: Exclude<Locale, "en">, file: unknown | null): void {
  DATA_OVERLAYS[locale] = (file ?? BUNDLED_DATA_OVERLAYS[locale]) as DataOverlayFile;
}

export function localizedAllergenLabel(raw: string, locale: Locale): string {
  const en = allergenLabel(raw);
  const ov = dataOverlayFor(locale)?.taxonomies?.allergens;
  if (!ov) return en;
  const key = raw.toLowerCase().trim();
  return resolveOverlay(ov[key], en);
}

const DIETARY_EN_CANONICAL: Record<string, string> = {
  "gluten-free": "Gluten-Free",
  vegan: "Vegan",
  vegetarian: "Vegetarian",
  "alcohol-free": "Alcohol-Free",
};

export function localizedDietaryLabel(rawTag: string, locale: Locale): string {
  const key = rawTag.toLowerCase().trim().replace(/\s+/g, "-");
  const en =
    DIETARY_EN_CANONICAL[key] ??
    rawTag
      .replace(/-/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  const ov = dataOverlayFor(locale)?.taxonomies?.dietaryTags;
  if (!ov) return en;
  return resolveOverlay(ov[key], en);
}

export function localizedFamilyName(familyId: string, locale: Locale): string {
  const en = isFamilyId(familyId) ? FAMILIES[familyId].name : familyId;
  const ov = dataOverlayFor(locale)?.taxonomies?.flavorFamilies;
  if (!ov) return en;
  return resolveOverlay(ov[familyId], en);
}

export function localizedFoodCategory(category: string, locale: Locale): string {
  const ov = dataOverlayFor(locale)?.taxonomies?.foodCategories;
  if (!ov) return category;
  return resolveOverlay(ov[category], category);
}

export function localizedFoodSubcategory(subcategory: string, locale: Locale): string {
  const ov = dataOverlayFor(locale)?.taxonomies?.foodSubcategories;
  if (!ov) return subcategory;
  return resolveOverlay(ov[subcategory], subcategory);
}

export function localizedTechniqueCategory(category: string, locale: Locale): string {
  const ov = dataOverlayFor(locale)?.taxonomies?.techniqueCategories;
  if (!ov) return category;
  return resolveOverlay(ov[category], category);
}

function ro(entry: OverlayEntry | undefined | null, en: string | undefined | null): string {
  if (typeof en !== "string" || en === "") return (en ?? "") as string;
  return resolveOverlay(entry, en);
}

export function localizeFood(food: Food, locale: Locale): Food {
  const ov = dataOverlayFor(locale);
  if (!ov) return food;
  const fOv = ov.foods?.[food.id];
  if (!fOv) return food;
  const out: Food = {
    ...food,
    name: ro(fOv.name, food.name),
    dosageGuidance: food.dosageGuidance ? ro(fOv.dosageGuidance, food.dosageGuidance) : food.dosageGuidance,
    description: ro(fOv.description, food.description),
    flavorProfile: ro(fOv.flavorProfile, food.flavorProfile),
  };
  if (food.culinaryStructure && typeof food.culinaryStructure.texture === "string") {
    out.culinaryStructure = { ...food.culinaryStructure, texture: ro(fOv.culinaryStructure?.texture, food.culinaryStructure.texture) };
  }
  if (food.persistenceCurve && typeof food.persistenceCurve.note === "string") {
    out.persistenceCurve = { ...food.persistenceCurve, note: ro(fOv.persistenceCurve?.note, food.persistenceCurve.note) };
  }
  if (Array.isArray(food.substitutions)) {
    out.substitutions = food.substitutions.map((sub) => {
      const sOv = fOv.substitutions?.[sub.substitute];
      let substitute = ro(sOv?.substitute, sub.substitute);
      if (substitute === sub.substitute && sub.foodId) {
        const linked = ov.foods?.[sub.foodId]?.name;
        // only reuse the linked food's localized name when the English label equals that food's English name
        if (linked && sha1Hex(sub.substitute) === linked.srcHash) substitute = ro(linked, sub.substitute);
      }
      return { ...sub, substitute, note: ro(sOv?.note, sub.note) };
    });
  }
  return out;
}

export function localizedSensoryDescriptor(raw: string, locale: Locale): string {
  return ro(dataOverlayFor(locale)?.taxonomies?.sensoryDescriptors?.[raw], raw);
}

export function localizedSensoryTag(raw: string, locale: Locale): string {
  return ro(dataOverlayFor(locale)?.taxonomies?.sensoryTags?.[raw], raw);
}

export function localizeCompound(compound: Compound, locale: Locale): Compound {
  const ov = dataOverlayFor(locale);
  if (!ov) return compound;
  const cOv = ov.compounds?.[compound.id];
  const tax = ov.taxonomies;
  const out: Compound = { ...compound, name: ro(cOv?.name, compound.name) };
  if (typeof compound.chemicalClass === "string") out.chemicalClass = ro(cOv?.chemicalClass, compound.chemicalClass);
  if (Array.isArray(compound.sensoryDescriptors) && tax?.sensoryDescriptors) {
    out.sensoryDescriptors = compound.sensoryDescriptors.map((d) => ro(tax.sensoryDescriptors?.[d], d));
  }
  if (Array.isArray(compound.sensoryTags) && tax?.sensoryTags) {
    out.sensoryTags = compound.sensoryTags.map((d) => ro(tax.sensoryTags?.[d], d));
  }
  if (cOv) {
    if (compound.solubility && typeof compound.solubility.note === "string") {
      out.solubility = { ...compound.solubility, note: ro(cOv.solubility?.note, compound.solubility.note) };
    }
    if (compound.volatility && typeof compound.volatility.heatNote === "string") {
      out.volatility = { ...compound.volatility, heatNote: ro(cOv.volatility?.heatNote, compound.volatility.heatNote) };
    }
    if (compound.odorThreshold && typeof compound.odorThreshold.note === "string") {
      out.odorThreshold = { ...compound.odorThreshold, note: ro(cOv.odorThreshold?.note, compound.odorThreshold.note) };
    }
    if (compound.persistenceCurve && typeof compound.persistenceCurve.note === "string") {
      out.persistenceCurve = { ...compound.persistenceCurve, note: ro(cOv.persistenceCurve?.note, compound.persistenceCurve.note) };
    }
    if (Array.isArray(compound.receptors)) {
      // receptor codes, pathway, potency, subtypes, regions and source stay universal
      out.receptors = compound.receptors.map((r) => {
        const rOv = cOv.receptors?.[r.receptor];
        if (!rOv) return r;
        return { ...r, sensation: ro(rOv.sensation, r.sensation), note: ro(rOv.note, r.note) };
      });
    }
  }
  return out;
}

export function localizeNote(note: FlavorNote, locale: Locale): FlavorNote {
  const ov = dataOverlayFor(locale);
  if (!ov) return note;
  const nOv = ov.flavorNotes?.[note.id];
  const name = resolveOverlay(nOv?.name, note.name);
  const description = resolveOverlay(nOv?.description, note.description);
  if (name === note.name && description === note.description) return note;
  return { ...note, name, description };
}

const TECH_PARAM_KEYS = ["temp", "time", "phOrSalinity", "thermalMode", "solventOrMedium"] as const;

export function localizeTechnique(technique: Technique, locale: Locale): Technique {
  const ov = dataOverlayFor(locale);
  if (!ov) return technique;
  const tOv = ov.techniques?.[technique.id];
  if (!tOv) return technique;
  const out: Technique = {
    ...technique,
    name: ro(tOv.name, technique.name),
    description: ro(tOv.description, technique.description),
    mechanism: ro(tOv.mechanism, technique.mechanism),
  };
  if (technique.parameters) {
    const params = { ...technique.parameters } as Record<string, unknown>;
    for (const k of TECH_PARAM_KEYS) {
      const v = params[k];
      if (typeof v === "string") params[k] = ro(tOv.parameters?.[k], v);
    }
    out.parameters = params as Technique["parameters"];
  }
  return out;
}

/** Wave 2 relationship prose. Keys are "<foodId>|<compoundId>", "<foodId>|<techniqueId>", "<foodAId>|<foodBId>" (seed order). */
export function localizedFoodCompoundNote(foodId: string, compoundId: string, english: string, locale: Locale): string {
  return ro(dataOverlayFor(locale)?.foodCompounds?.[foodId + "|" + compoundId]?.note, english);
}

export function localizedFoodTechniqueEffect(foodId: string, techniqueId: string, english: string, locale: Locale): string {
  return ro(dataOverlayFor(locale)?.foodTechniques?.[foodId + "|" + techniqueId]?.effect, english);
}

/** Tries the seed-order key first, then the reversed key, so callers that normalise pair order still resolve. */
export function localizedPairingRationale(foodAId: string, foodBId: string, english: string, locale: Locale): string {
  const fp = dataOverlayFor(locale)?.foodPairings;
  if (!fp) return english;
  return ro(fp[foodAId + "|" + foodBId]?.rationale ?? fp[foodBId + "|" + foodAId]?.rationale, english);
}

export function localizeAvoidPairing(ap: AvoidPairing, locale: Locale): AvoidPairing {
  const ov = dataOverlayFor(locale);
  if (!ov || !ap.id) return ap;
  const aOv = ov.avoidPairings?.[ap.id];
  if (!aOv) return ap;
  const reason = resolveOverlay(aOv.reason, ap.reason ?? "");
  const structuralCause = ap.clashType
    ? resolveOverlay(aOv.structuralCause, ap.clashType)
    : ap.clashType;
  if (reason === ap.reason && structuralCause === ap.clashType) return ap;
  return {
    ...ap,
    reason,
    clashType: structuralCause,
  };
}

export function localizedEntityLabel(type: "food" | "compound" | "note" | "technique", locale: Locale): string {
  return t(locale, `entity.${type}`);
}

export function localizedPairingType(pairingType: string, locale: Locale): string {
  const low = String(pairingType || "").toLowerCase().trim();
  if (low === "harmonic") return t(locale, "food.pairingLegendHarmonic");
  if (low === "contrasting") return t(locale, "food.pairingLegendContrasting");
  if (low === "bridge") return t(locale, "food.pairingLegendBridge");
  return pairingType;
}

export function localizedPairingTier(tier: string, locale: Locale): string {
  const low = String(tier || "").toLowerCase().trim();
  if (low === "classic") return t(locale, "pairing.tierClassic");
  if (low === "unexpected") return t(locale, "pairing.tierUnexpected");
  if (low === "bridge") return t(locale, "pairing.tierBridge");
  if (low === "experimental") return t(locale, "pairing.tierExperimental");
  return tier ? tier.charAt(0).toUpperCase() + tier.slice(1) : tier;
}

export function localizedProminence(prominence: string, locale: Locale): string {
  const low = String(prominence || "").toLowerCase().trim();
  if (low === "primary") return t(locale, "food.prominencePrimary");
  if (low === "secondary") return t(locale, "food.prominenceSecondary");
  if (low === "trace") return t(locale, "food.prominenceTrace");
  return prominence;
}

export function localizedBarRole(roleId: string, locale: Locale): string {
  const key = `barRole.${String(roleId || "").toLowerCase().trim()}`;
  if (key in EN_STRINGS) return t(locale, key);
  return roleId;
}

export function localizedStructureValue(raw: string, locale: Locale): string {
  const norm = String(raw || "").toLowerCase().trim().replace(/[\s_]+/g, "-");
  const key = `struct.${norm}`;
  if (key in EN_STRINGS) return t(locale, key);
  const roleKey = `barRole.${norm}`;
  if (roleKey in EN_STRINGS) return t(locale, roleKey);
  return raw;
}

export function localizedFinishLabel(raw: string, locale: Locale): string {
  const low = String(raw || "").toLowerCase().trim();
  if (low === "flash") return t(locale, "charts.finishFlash");
  if (low === "short") return t(locale, "charts.finishShort");
  if (low === "medium") return t(locale, "charts.finishMedium");
  if (low === "long") return t(locale, "charts.finishLong");
  if (low === "extended") return t(locale, "charts.finishExtended");
  return raw;
}

export function localizedPresetLabel(presetKey: string, fallback: string, locale: Locale): string {
  const key = `preset.${presetKey}`;
  if (key in EN_STRINGS) return t(locale, key);
  return fallback;
}

const COMPOUND_HEADING_KEY_MAP: Record<string, string> = {
  "Molecules in the cup": "food.moleculesInCup",
  "Molecules in the glass": "food.moleculesInGlass",
  "Molecules in the brew": "food.moleculesInBrew",
  "Molecules in the spirit": "food.moleculesInSpirit",
  "Molecules in the roast & cacao": "food.moleculesInRoastCacao",
  "Molecules in the ferment": "food.moleculesInFerment",
  "Molecules in the spice": "food.moleculesInSpice",
  "Molecules in the herb": "food.moleculesInHerb",
  "Molecules in the dairy": "food.moleculesInDairy",
  "Molecules in the fruit": "food.moleculesInFruit",
  "Molecules in the vegetable": "food.moleculesInVegetable",
  "Molecules in the oil": "food.moleculesInOil",
  "Molecules in the kernel & seed": "food.moleculesInKernelSeed",
  "Molecules in the grain": "food.moleculesInGrain",
  "Molecules in the cut & catch": "food.moleculesInCutCatch",
  "Key aromatic compounds": "food.moleculesInEntry",
};

export function localizedCompoundSectionHeading(englishHeading: string, locale: Locale): string {
  const key = COMPOUND_HEADING_KEY_MAP[englishHeading];
  return key ? t(locale, key) : englishHeading;
}

/** Serving-temperature free text from beverageStructure.servingTempC: localize the word phrases, keep numbers/units verbatim. */
const SERVING_TEMP_PHRASES: Array<[RegExp, string]> = [
  [/\bChilled in cocktails\b/g, "beverage.serve.chilledInCocktails"],
  [/\bBar Modifier\b/g, "beverage.serve.barModifier"],
  [/\bChilled\b/g, "beverage.serve.chilled"],
  [/\bNeat\b/g, "beverage.serve.neat"],
  [/\bAmbient\b/g, "beverage.serve.ambient"],
  [/\bIced\b/g, "beverage.serve.iced"],
  [/\bDashed\b/g, "beverage.serve.dashed"],
  [/\bModifier\b/g, "beverage.serve.modifier"],
  [/ or /g, "beverage.serve.or"],
];
export function localizedServingTemp(raw: string, locale: Locale): string {
  if (locale === "en" || !raw) return raw;
  let out = raw;
  for (const [re, key] of SERVING_TEMP_PHRASES) {
    out = out.replace(re, (m) => {
      const v = t(locale, key, {}, m.trim());
      return m.startsWith(" ") ? " " + v + " " : v;
    });
  }
  return out;
}
