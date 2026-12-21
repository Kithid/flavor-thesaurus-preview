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
  };
  foods?: Record<string, Record<string, OverlayEntry>>;
  compounds?: Record<string, Record<string, OverlayEntry>>;
  flavorNotes?: Record<string, Record<string, OverlayEntry>>;
  techniques?: Record<string, Record<string, OverlayEntry>>;
  avoidPairings?: Record<string, Record<string, OverlayEntry>>;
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
  if (SHA1_CACHE.size < 4000) SHA1_CACHE.set(input, hex);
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

export function localizeFood(food: Food, locale: Locale): Food {
  const ov = dataOverlayFor(locale);
  if (!ov) return food;
  const fOv = ov.foods?.[food.id];
  const name = resolveOverlay(fOv?.name, food.name);
  const dosageGuidance = food.dosageGuidance
    ? resolveOverlay(fOv?.dosageGuidance, food.dosageGuidance)
    : food.dosageGuidance;
  const description = resolveOverlay(fOv?.description, food.description);
  const flavorProfile = resolveOverlay(fOv?.flavorProfile, food.flavorProfile);
  if (
    name === food.name &&
    dosageGuidance === food.dosageGuidance &&
    description === food.description &&
    flavorProfile === food.flavorProfile
  ) {
    return food;
  }
  return {
    ...food,
    name,
    dosageGuidance,
    description,
    flavorProfile,
  };
}

export function localizeCompound(compound: Compound, locale: Locale): Compound {
  const ov = dataOverlayFor(locale);
  if (!ov) return compound;
  const cOv = ov.compounds?.[compound.id];
  const name = resolveOverlay(cOv?.name, compound.name);
  return name === compound.name ? compound : { ...compound, name };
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

export function localizeTechnique(technique: Technique, locale: Locale): Technique {
  const ov = dataOverlayFor(locale);
  if (!ov) return technique;
  const tOv = ov.techniques?.[technique.id];
  const name = resolveOverlay(tOv?.name, technique.name);
  const description = resolveOverlay(tOv?.description, technique.description);
  const mechanism = resolveOverlay(tOv?.mechanism, technique.mechanism);
  if (
    name === technique.name &&
    description === technique.description &&
    mechanism === technique.mechanism
  ) {
    return technique;
  }
  return { ...technique, name, description, mechanism };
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
