import { SPOTLIGHT_ROTATION } from "./spotlightRotation";
import { getFoodArt } from "./artManifest";
import { asymmetricMatrixPresets, beveragePresets } from "./presets";
import { cleanCurve } from "./persistence";
import seedData from "../../data/seed-data.json";
import { FAMILIES, isFamilyId, WHEEL_ORDER, type FamilyId } from "./families";
import { computeMatrixAffinity, matchesEntityQuery, matchesWordQuery, rankSearchHit, bridgeContextAdjustment } from "./searchUtils";
import type {
  AvoidPairing,
  BridgeSuggestion,
  Compound,
  CompoundFlavorNote,
  CustomFieldValue,
  EntityType,
  FamilyScore,
  FlavorNote,
  Food,
  FoodCompound,
  FoodPairing,
  FoodTechnique,
  SearchHit,
  Technique,
} from "./types";
import { ENTITY_HREF } from "./types";

export const IS_STATIC_EXPORT =
  process.env.NEXT_PUBLIC_STATIC_EXPORT === "1" || process.env.NEXT_STATIC_EXPORT === "1";

const PROMINENCE_WEIGHT = { primary: 3, secondary: 2, trace: 1 } as const;
const INTENSITY_WEIGHT = { primary: 2, secondary: 1 } as const;

type SeedDataset = {
  foods: Food[];
  compounds: Compound[];
  flavorNotes: FlavorNote[];
  techniques: Technique[];
  relationships: {
    foodCompounds: FoodCompound[];
    compoundFlavorNotes: CompoundFlavorNote[];
    foodTechniques: FoodTechnique[];
    foodPairings: FoodPairing[];
    avoidPairings?: AvoidPairing[];
  };
  avoidPairings?: AvoidPairing[];
};

const dataset = seedData as unknown as SeedDataset;

function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

// Pre-sorted entity arrays (matching SQL ORDER BY)
const ALL_FOODS: Food[] = dataset.foods.map((f) => ({ ...f, persistenceCurve: cleanCurve(f.persistenceCurve) })).sort((a, b) => a.name.localeCompare(b.name));
const ALL_COMPOUNDS: Compound[] = dataset.compounds.map((c) => ({ ...c, persistenceCurve: cleanCurve(c.persistenceCurve) })).sort((a, b) => a.name.localeCompare(b.name));
const ALL_NOTES: FlavorNote[] = [...dataset.flavorNotes].sort(
  (a, b) => a.level - b.level || a.name.localeCompare(b.name),
);
const ALL_TECHNIQUES: Technique[] = [...dataset.techniques].sort((a, b) => a.name.localeCompare(b.name));

// O(1) lookup maps
const FOOD_BY_ID = new Map<string, Food>(ALL_FOODS.map((f) => [f.id, f]));
const COMPOUND_BY_ID = new Map<string, Compound>(ALL_COMPOUNDS.map((c) => [c.id, c]));
const NOTE_BY_ID = new Map<string, FlavorNote>(ALL_NOTES.map((n) => [n.id, n]));
const TECHNIQUE_BY_ID = new Map<string, Technique>(ALL_TECHNIQUES.map((t) => [t.id, t]));

// Relationship indexes
const FC_ALL: FoodCompound[] = dataset.relationships.foodCompounds;
const CFN_ALL: CompoundFlavorNote[] = dataset.relationships.compoundFlavorNotes;
const FT_ALL: FoodTechnique[] = dataset.relationships.foodTechniques;
const FP_ALL: FoodPairing[] = dataset.relationships.foodPairings.map((p) => {
  const [foodAId, foodBId] = orderedPair(p.foodAId, p.foodBId);
  return { ...p, foodAId, foodBId };
});

const AP_ALL: AvoidPairing[] = (dataset.avoidPairings ?? dataset.relationships?.avoidPairings ?? []).map((p) => {
  const [foodAId, foodBId] = orderedPair(p.foodAId, p.foodBId);
  return {
    ...p,
    foodAId,
    foodBId,
    clashType: p.clashType ?? ((p as Record<string, unknown>).structuralCause as string | undefined) ?? "",
    reason: p.reason ?? p.rationale ?? p.mechanism ?? "",
  };
});
const AP_BY_PAIR = new Map<string, AvoidPairing>();
const AP_BY_FOOD = new Map<string, AvoidPairing[]>();
for (const row of AP_ALL) {
  AP_BY_PAIR.set(`${row.foodAId}::${row.foodBId}`, row);
  if (!AP_BY_FOOD.has(row.foodAId)) AP_BY_FOOD.set(row.foodAId, []);
  AP_BY_FOOD.get(row.foodAId)!.push(row);
  if (!AP_BY_FOOD.has(row.foodBId)) AP_BY_FOOD.set(row.foodBId, []);
  AP_BY_FOOD.get(row.foodBId)!.push(row);
}

const FC_BY_FOOD = new Map<string, FoodCompound[]>();
const FC_BY_COMPOUND = new Map<string, FoodCompound[]>();
for (const row of FC_ALL) {
  if (!FC_BY_FOOD.has(row.foodId)) FC_BY_FOOD.set(row.foodId, []);
  FC_BY_FOOD.get(row.foodId)!.push(row);
  if (!FC_BY_COMPOUND.has(row.compoundId)) FC_BY_COMPOUND.set(row.compoundId, []);
  FC_BY_COMPOUND.get(row.compoundId)!.push(row);
}

const CFN_BY_COMPOUND = new Map<string, CompoundFlavorNote[]>();
const CFN_BY_NOTE = new Map<string, CompoundFlavorNote[]>();
for (const row of CFN_ALL) {
  if (!CFN_BY_COMPOUND.has(row.compoundId)) CFN_BY_COMPOUND.set(row.compoundId, []);
  CFN_BY_COMPOUND.get(row.compoundId)!.push(row);
  if (!CFN_BY_NOTE.has(row.flavorNoteId)) CFN_BY_NOTE.set(row.flavorNoteId, []);
  CFN_BY_NOTE.get(row.flavorNoteId)!.push(row);
}

const FT_BY_FOOD = new Map<string, FoodTechnique[]>();
const FT_BY_TECHNIQUE = new Map<string, FoodTechnique[]>();
for (const row of FT_ALL) {
  if (!FT_BY_FOOD.has(row.foodId)) FT_BY_FOOD.set(row.foodId, []);
  FT_BY_FOOD.get(row.foodId)!.push(row);
  if (!FT_BY_TECHNIQUE.has(row.techniqueId)) FT_BY_TECHNIQUE.set(row.techniqueId, []);
  FT_BY_TECHNIQUE.get(row.techniqueId)!.push(row);
}

const FP_BY_PAIR = new Map<string, FoodPairing>();
const FP_BY_FOOD = new Map<string, FoodPairing[]>();
for (const row of FP_ALL) {
  FP_BY_PAIR.set(`${row.foodAId}::${row.foodBId}`, row);
  if (!FP_BY_FOOD.has(row.foodAId)) FP_BY_FOOD.set(row.foodAId, []);
  FP_BY_FOOD.get(row.foodAId)!.push(row);
  if (!FP_BY_FOOD.has(row.foodBId)) FP_BY_FOOD.set(row.foodBId, []);
  FP_BY_FOOD.get(row.foodBId)!.push(row);
}

function compoundSensoryTags(compound: Compound): string[] {
  if (compound.sensoryTags && compound.sensoryTags.length > 0) return compound.sensoryTags;
  if (compound.sensoryDescriptors && compound.sensoryDescriptors.length > 0) {
    return compound.sensoryDescriptors.slice(0, 4);
  }
  return (CFN_BY_COMPOUND.get(compound.id) ?? [])
    .map((l) => NOTE_BY_ID.get(l.flavorNoteId)?.name)
    .filter((v): v is string => !!v)
    .slice(0, 4);
}

export function staticCounts() {
  return {
    foods: ALL_FOODS.length,
    compounds: ALL_COMPOUNDS.length,
    notes: ALL_NOTES.length,
    techniques: ALL_TECHNIQUES.length,
    foodCompounds: FC_ALL.length,
    compoundFlavorNotes: CFN_ALL.length,
    foodTechniques: FT_ALL.length,
    foodPairings: FP_ALL.length,
  };
}

export function listFoods(filters?: { category?: string; q?: string; family?: string }): Food[] {
  let rows = ALL_FOODS;
  if (filters?.category) rows = rows.filter((f) => f.category === filters.category);
  if (filters?.q) {
    const q = filters.q;
    rows = rows.filter((f) =>
      matchesWordQuery(`${f.name} ${f.flavorProfile} ${f.description} ${f.category} ${f.subcategory}`, q),
    );
  }
  if (filters?.family) {
    const ids = new Set(foodIdsForFamily(filters.family));
    rows = rows.filter((f) => ids.has(f.id));
  }
  return rows;
}

export function listCompounds(filters?: { q?: string; family?: string; foodId?: string }): Compound[] {
  let rows = ALL_COMPOUNDS;
  if (filters?.q) {
    const q = filters.q;
    rows = rows.filter((c) =>
      matchesWordQuery(
        `${c.name} ${c.formula} ${c.casNumber} ${c.chemicalClass} ${(c.sensoryTags ?? []).join(" ")} ${c.sensoryDescriptors.join(" ")}`,
        q,
      ),
    );
  }
  if (filters?.foodId) {
    const ids = new Set((FC_BY_FOOD.get(filters.foodId) ?? []).map((r) => r.compoundId));
    rows = rows.filter((c) => ids.has(c.id));
  }
  if (filters?.family) {
    const ids = new Set(compoundIdsForFamily(filters.family));
    rows = rows.filter((c) => ids.has(c.id));
  }
  return rows;
}

export function listNotes(filters?: { q?: string; family?: string; level?: number }): FlavorNote[] {
  let rows = ALL_NOTES;
  if (filters?.level) rows = rows.filter((n) => n.level === filters.level);
  if (filters?.family) {
    rows = rows.filter((n) => n.id === filters.family || n.parentId === filters.family);
  }
  if (filters?.q) {
    const q = filters.q;
    rows = rows.filter((n) => matchesWordQuery(`${n.name} ${n.description}`, q));
  }
  return rows;
}

export function listTechniques(filters?: { q?: string; category?: string; foodId?: string }): Technique[] {
  let rows = ALL_TECHNIQUES;
  if (filters?.category) rows = rows.filter((t) => t.category === filters.category);
  if (filters?.foodId) {
    const ids = new Set((FT_BY_FOOD.get(filters.foodId) ?? []).map((r) => r.techniqueId));
    rows = rows.filter((t) => ids.has(t.id));
  }
  if (filters?.q) {
    const q = filters.q;
    rows = rows.filter((t) =>
      matchesWordQuery(`${t.name} ${t.description} ${t.mechanism} ${t.category}`, q),
    );
  }
  return rows;
}

export function getFood(id: string): Food | null {
  return FOOD_BY_ID.get(id) ?? null;
}

export function getCompound(id: string): Compound | null {
  return COMPOUND_BY_ID.get(id) ?? null;
}

export function getNote(id: string): FlavorNote | null {
  return NOTE_BY_ID.get(id) ?? null;
}

export function getTechnique(id: string): Technique | null {
  return TECHNIQUE_BY_ID.get(id) ?? null;
}

export function rootFamilyId(noteId: string, notes = NOTE_BY_ID): FamilyId | null {
  let current = notes.get(noteId);
  const seen = new Set<string>();
  while (current) {
    if (current.level === 1 && isFamilyId(current.id)) return current.id;
    if (!current.parentId || seen.has(current.id)) break;
    seen.add(current.id);
    current = notes.get(current.parentId);
  }
  return isFamilyId(noteId) ? noteId : null;
}

export function compoundIdsForFamily(familyId: string): string[] {
  const noteIds = ALL_NOTES.filter((n) => n.id === familyId || n.parentId === familyId).map((n) => n.id);
  const out = new Set<string>();
  for (const nid of noteIds) {
    for (const link of CFN_BY_NOTE.get(nid) ?? []) out.add(link.compoundId);
  }
  return [...out];
}

export function foodIdsForFamily(familyId: string): string[] {
  const cids = compoundIdsForFamily(familyId);
  const out = new Set<string>();
  for (const cid of cids) {
    for (const link of FC_BY_COMPOUND.get(cid) ?? []) out.add(link.foodId);
  }
  return [...out];
}

export function dominantFamilyForFood(foodId: string): FamilyId | null {
  const profile = flavorProfile("food", foodId);
  const top = [...profile].sort((a, b) => b.score - a.score)[0];
  return top && top.score > 0 && isFamilyId(top.familyId) ? top.familyId : null;
}

export function dominantFamilyForCompound(compoundId: string): FamilyId | null {
  const links = [...(CFN_BY_COMPOUND.get(compoundId) ?? [])].sort(
    (a, b) => INTENSITY_WEIGHT[b.intensity] - INTENSITY_WEIGHT[a.intensity],
  );
  for (const link of links) {
    const root = rootFamilyId(link.flavorNoteId);
    if (root) return root;
  }
  return null;
}

export function flavorProfile(kind: "food" | "compound", id: string): FamilyScore[] {
  const scores = new Map<
    string,
    { score: number; notes: Map<string, number>; compounds: Map<string, Compound> }
  >();
  for (const familyId of WHEEL_ORDER) {
    scores.set(familyId, { score: 0, notes: new Map(), compounds: new Map() });
  }

  const add = (compoundId: string, compoundWeight: number) => {
    const compound = COMPOUND_BY_ID.get(compoundId);
    for (const link of CFN_BY_COMPOUND.get(compoundId) ?? []) {
      const note = NOTE_BY_ID.get(link.flavorNoteId);
      const root = rootFamilyId(link.flavorNoteId);
      if (!note || !root) continue;
      const bucket = scores.get(root)!;
      const addScore = compoundWeight * INTENSITY_WEIGHT[link.intensity];
      bucket.score += addScore;
      bucket.notes.set(note.id, (bucket.notes.get(note.id) ?? 0) + addScore);
      if (compound) bucket.compounds.set(compound.id, compound);
    }
  };

  let overrides: Record<string, number> | undefined;
  if (kind === "food") {
    overrides = FOOD_BY_ID.get(id)?.sensoryOverrides;
    for (const link of FC_BY_FOOD.get(id) ?? []) add(link.compoundId, PROMINENCE_WEIGHT[link.prominence] ?? 1);
  } else {
    add(id, 3);
  }

  const max = Math.max(1, ...[...scores.values()].map((s) => s.score));
  const hasOverrides = Boolean(overrides && Object.keys(overrides).length > 0);

  return WHEEL_ORDER.map((familyId) => {
    const bucket = scores.get(familyId)!;
    let finalScore = bucket.score / max;
    if (hasOverrides && overrides) {
      if (Object.prototype.hasOwnProperty.call(overrides, familyId)) {
        const rawVal = Number(overrides[familyId]);
        finalScore = Number.isFinite(rawVal) ? Math.max(0, Math.min(100, rawVal)) / 100 : 0;
      } else {
        finalScore = 0;
      }
    }
    return {
      familyId,
      name: FAMILIES[familyId].name,
      score: finalScore,
      notes: [...bucket.notes.entries()]
        .map(([noteId, score]) => ({
          id: noteId,
          name: NOTE_BY_ID.get(noteId)?.name ?? noteId,
          score,
        }))
        .sort((a, b) => b.score - a.score),
      compounds: [...bucket.compounds.values()].map((c) => ({
        id: c.id,
        name: c.name,
        formula: c.formula,
      })),
    };
  });
}

export function getFoodDetail(id: string) {
  const food = getFood(id);
  if (!food) return null;
  const compounds = (FC_BY_FOOD.get(id) ?? [])
    .map((link) => ({ ...link, compound: getCompound(link.compoundId) }))
    .filter((x) => x.compound);
  const techniques = (FT_BY_FOOD.get(id) ?? [])
    .map((link) => ({ ...link, technique: getTechnique(link.techniqueId) }))
    .filter((x) => x.technique);
  const pairings = (FP_BY_FOOD.get(id) ?? [])
    .map((p) => {
      const otherId = p.foodAId === id ? p.foodBId : p.foodAId;
      return {
        ...p,
        other: getFood(otherId),
        sharedCompounds: p.sharedCompoundIds.map((cid) => getCompound(cid)).filter(Boolean),
      };
    })
    .filter((p) => p.other);
  const avoidPairings = (AP_BY_FOOD.get(id) ?? [])
    .map((p) => {
      const otherId = p.foodAId === id ? p.foodBId : p.foodAId;
      return { ...p, other: getFood(otherId) };
    })
    .filter((p) => p.other);
  return {
    food,
    compounds,
    techniques,
    pairings,
    avoidPairings,
    profile: flavorProfile("food", id),
    dominantFamily: dominantFamilyForFood(id),
    customFields: [] as CustomFieldValue[],
  };
}

export function getCompoundDetail(id: string) {
  const compound = getCompound(id);
  if (!compound) return null;
  const foods = (FC_BY_COMPOUND.get(id) ?? [])
    .map((link) => ({ ...link, food: getFood(link.foodId) }))
    .filter((x) => x.food);
  const notes = (CFN_BY_COMPOUND.get(id) ?? [])
    .map((link) => ({ ...link, note: getNote(link.flavorNoteId) }))
    .filter((x) => x.note);
  return {
    compound,
    foods,
    notes,
    profile: flavorProfile("compound", id),
    dominantFamily: dominantFamilyForCompound(id),
    customFields: [] as CustomFieldValue[],
  };
}

export function getNoteDetail(id: string) {
  const note = getNote(id);
  if (!note) return null;
  const children = note.level === 1 ? listNotes({ family: note.id }).filter((n) => n.level === 2) : [];
  const parent = note.parentId ? getNote(note.parentId) : null;
  const noteIds = note.level === 1 ? [note.id, ...children.map((c) => c.id)] : [note.id];
  const noteIdSet = new Set(noteIds);
  const compoundLinks: CompoundFlavorNote[] = [];
  for (const nid of noteIds) {
    for (const link of CFN_BY_NOTE.get(nid) ?? []) compoundLinks.push(link);
  }
  const compounds = compoundLinks
    .map((link) => ({ ...link, compound: getCompound(link.compoundId) }))
    .filter((x) => x.compound);

  // Prefer directFlavorNoteIds when populated; fall back to compound rollups only if none match
  const directMatchedFoods = ALL_FOODS.filter(
    (f) => f.directFlavorNoteIds?.some((nid) => noteIdSet.has(nid)),
  );
  let foods: Food[];
  if (directMatchedFoods.length > 0) {
    foods = directMatchedFoods;
  } else {
    const foodIdSet = new Set<string>();
    for (const l of compoundLinks) {
      for (const fc of FC_BY_COMPOUND.get(l.compoundId) ?? []) foodIdSet.add(fc.foodId);
    }
    foods = [...foodIdSet].map((fid) => getFood(fid)).filter((f): f is Food => !!f);
  }
  return {
    note,
    parent,
    children,
    compounds,
    foods,
    familyId: rootFamilyId(note.id),
    customFields: [] as CustomFieldValue[],
  };
}

export function getTechniqueDetail(id: string) {
  const technique = getTechnique(id);
  if (!technique) return null;
  const foods = (FT_BY_TECHNIQUE.get(id) ?? [])
    .map((link) => ({ ...link, food: getFood(link.foodId) }))
    .filter((x) => x.food);
  const relatedCompounds = (technique.relatedCompoundIds ?? [])
    .map((cid) => getCompound(cid))
    .filter((c): c is Compound => !!c);
  return {
    technique,
    foods,
    relatedCompounds,
    customFields: [] as CustomFieldValue[],
  };
}

export function sharedCompounds(foodA: string, foodB: string) {
  const a = new Set((FC_BY_FOOD.get(foodA) ?? []).map((r) => r.compoundId));
  return (FC_BY_FOOD.get(foodB) ?? [])
    .map((r) => r.compoundId)
    .filter((id) => a.has(id))
    .map((id) => getCompound(id))
    .filter((c): c is Compound => !!c);
}

export function getPairing(foodA: string, foodB: string) {
  const [a, b] = orderedPair(foodA, foodB);
  return FP_BY_PAIR.get(`${a}::${b}`) ?? null;
}

export function getAvoidPairing(foodA: string, foodB: string): AvoidPairing | null {
  const [a, b] = orderedPair(foodA, foodB);
  return AP_BY_PAIR.get(`${a}::${b}`) ?? null;
}

function computeBridgeSuggestions(foodAId: string, foodBId: string): BridgeSuggestion[] {
  const compoundsA = new Set((FC_BY_FOOD.get(foodAId) ?? []).map((r) => r.compoundId));
  const compoundsB = new Set((FC_BY_FOOD.get(foodBId) ?? []).map((r) => r.compoundId));
  const pairedWithA = new Set(
    (FP_BY_FOOD.get(foodAId) ?? []).map((p) => (p.foodAId === foodAId ? p.foodBId : p.foodAId)),
  );
  const pairedWithB = new Set(
    (FP_BY_FOOD.get(foodBId) ?? []).map((p) => (p.foodAId === foodBId ? p.foodBId : p.foodAId)),
  );

  const foodA = FOOD_BY_ID.get(foodAId) ?? null;
  const foodB = FOOD_BY_ID.get(foodBId) ?? null;
  const candidates: BridgeSuggestion[] = [];
  for (const f of ALL_FOODS) {
    if (f.id === foodAId || f.id === foodBId) continue;
    const isPairedA = pairedWithA.has(f.id);
    const isPairedB = pairedWithB.has(f.id);
    const fComps = (FC_BY_FOOD.get(f.id) ?? []).map((r) => r.compoundId);
    const sharedA = fComps
      .filter((cid) => compoundsA.has(cid))
      .map((cid) => COMPOUND_BY_ID.get(cid)?.name ?? cid);
    const sharedB = fComps
      .filter((cid) => compoundsB.has(cid))
      .map((cid) => COMPOUND_BY_ID.get(cid)?.name ?? cid);

    const connectsA = isPairedA || sharedA.length > 0;
    const connectsB = isPairedB || sharedB.length > 0;
    if (!connectsA || !connectsB) continue;

    const score =
      (isPairedA ? 35 : 0) +
      (isPairedB ? 35 : 0) +
      Math.min(15, sharedA.length * 6) +
      Math.min(15, sharedB.length * 6) +
      bridgeContextAdjustment(foodA, foodB, f);

    const parts: string[] = [];
    if (isPairedA && isPairedB) {
      parts.push("Directly paired with both ingredients");
    } else if (isPairedA) {
      parts.push(`Paired with the first & shares ${sharedB.slice(0, 2).join(", ")} with the second`);
    } else if (isPairedB) {
      parts.push(`Paired with the second & shares ${sharedA.slice(0, 2).join(", ")} with the first`);
    } else {
      parts.push(`Shares ${sharedA.slice(0, 2).join(", ")} & ${sharedB.slice(0, 2).join(", ")} across both`);
    }

    candidates.push({
      foodId: f.id,
      name: f.name,
      familyId: dominantFamilyForFood(f.id),
      reason: parts.join(" · "),
      score,
      sharedWithA: sharedA.slice(0, 3),
      sharedWithB: sharedB.slice(0, 3),
      pairedWithA: isPairedA,
      pairedWithB: isPairedB,
    });
  }

  if (candidates.length < 3) {
    const profA = flavorProfile("food", foodAId).filter((p) => p.score >= 0.35);
    const profB = flavorProfile("food", foodBId).filter((p) => p.score >= 0.35);
    const topFamA = new Map(profA.map((p) => [p.familyId, p.name]));
    const topFamB = new Map(profB.map((p) => [p.familyId, p.name]));
    const existing = new Set(candidates.map((c) => c.foodId));

    for (const f of ALL_FOODS) {
      if (f.id === foodAId || f.id === foodBId || existing.has(f.id)) continue;
      const isPairedA = pairedWithA.has(f.id);
      const isPairedB = pairedWithB.has(f.id);
      if (!isPairedA && !isPairedB) continue;
      const fProf = flavorProfile("food", f.id).filter((p) => p.score >= 0.3);
      if (isPairedA) {
        const sharedFam = fProf.find((p) => topFamB.has(p.familyId));
        if (sharedFam) {
          candidates.push({
            foodId: f.id,
            name: f.name,
            familyId: dominantFamilyForFood(f.id),
            reason: `Paired with the first & bridges into the second's ${topFamB.get(sharedFam.familyId)} register`,
            score: 28 + Math.round(sharedFam.score * 20) + bridgeContextAdjustment(foodA, foodB, f),
            sharedWithA: [],
            sharedWithB: [],
            pairedWithA: true,
            pairedWithB: false,
          });
        }
      } else if (isPairedB) {
        const sharedFam = fProf.find((p) => topFamA.has(p.familyId));
        if (sharedFam) {
          candidates.push({
            foodId: f.id,
            name: f.name,
            familyId: dominantFamilyForFood(f.id),
            reason: `Paired with the second & bridges into the first's ${topFamA.get(sharedFam.familyId)} register`,
            score: 28 + Math.round(sharedFam.score * 20) + bridgeContextAdjustment(foodA, foodB, f),
            sharedWithA: [],
            sharedWithB: [],
            pairedWithA: false,
            pairedWithB: true,
          });
        }
      }
    }
  }

  return candidates.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, 4);
}

export function searchCatalog(opts: {
  q?: string;
  types?: EntityType[];
  category?: string;
  family?: string;
  relatedType?: EntityType;
  relatedId?: string;
  techniqueCategory?: string;
}): SearchHit[] {
  const q = (opts.q ?? "").trim();
  const types = opts.types?.length ? opts.types : (["food", "compound", "note", "technique"] as EntityType[]);
  const hits: SearchHit[] = [];

  const relatedFoodIds = new Set<string>();
  const relatedCompoundIds = new Set<string>();
  const relatedNoteIds = new Set<string>();
  const relatedTechniqueIds = new Set<string>();

  if (opts.relatedType && opts.relatedId) {
    if (opts.relatedType === "compound") {
      relatedCompoundIds.add(opts.relatedId);
      for (const row of FC_BY_COMPOUND.get(opts.relatedId) ?? []) relatedFoodIds.add(row.foodId);
      for (const row of CFN_BY_COMPOUND.get(opts.relatedId) ?? []) relatedNoteIds.add(row.flavorNoteId);
    } else if (opts.relatedType === "note") {
      const detail = getNoteDetail(opts.relatedId);
      relatedNoteIds.add(opts.relatedId);
      for (const c of detail?.compounds ?? []) relatedCompoundIds.add(c.compoundId);
      for (const f of detail?.foods ?? []) relatedFoodIds.add(f.id);
    } else if (opts.relatedType === "food") {
      relatedFoodIds.add(opts.relatedId);
      const detail = getFoodDetail(opts.relatedId);
      for (const c of detail?.compounds ?? []) relatedCompoundIds.add(c.compoundId);
      for (const t of detail?.techniques ?? []) relatedTechniqueIds.add(t.techniqueId);
      for (const p of detail?.pairings ?? []) if (p.other) relatedFoodIds.add(p.other.id);
      for (const cid of relatedCompoundIds) {
        for (const row of CFN_BY_COMPOUND.get(cid) ?? []) relatedNoteIds.add(row.flavorNoteId);
      }
    } else if (opts.relatedType === "technique") {
      relatedTechniqueIds.add(opts.relatedId);
      for (const row of FT_BY_TECHNIQUE.get(opts.relatedId) ?? []) relatedFoodIds.add(row.foodId);
    }
  }

  const matches = (text: string) => matchesWordQuery(text, q);

  if (types.includes("food")) {
    for (const food of listFoods({ category: opts.category, family: opts.family })) {
      if (opts.relatedType && relatedFoodIds.size && !relatedFoodIds.has(food.id) && food.id !== opts.relatedId) {
        continue;
      }
      if (opts.relatedType && !relatedFoodIds.size && opts.relatedType !== "food") continue;
      const primary = `${food.name} ${food.id} ${food.category} ${food.subcategory} ${food.flavorProfile}`;
      if (q && !matchesEntityQuery(primary, food.description, q)) continue;
      hits.push({
        type: "food",
        id: food.id,
        name: food.name,
        subtitle: `${food.category} · ${food.flavorProfile}`,
        familyId: dominantFamilyForFood(food.id),
        href: ENTITY_HREF.food(food.id),
      });
    }
  }

  if (types.includes("compound")) {
    for (const compound of listCompounds({ family: opts.family })) {
      if (opts.relatedType && relatedCompoundIds.size && !relatedCompoundIds.has(compound.id)) continue;
      if (opts.relatedType && !relatedCompoundIds.size && opts.relatedType !== "compound") continue;
      const tags = compoundSensoryTags(compound);
      const blob = `${compound.name} ${compound.id} ${compound.formula} ${compound.casNumber} ${compound.chemicalClass} ${tags.join(" ")} ${compound.sensoryDescriptors.join(" ")}`;
      if (q && !matches(blob)) continue;
      hits.push({
        type: "compound",
        id: compound.id,
        name: compound.name,
        subtitle: compound.chemicalClass,
        familyId: dominantFamilyForCompound(compound.id),
        formula: compound.formula,
        casNumber: compound.casNumber,
        sensoryTags: tags,
        href: ENTITY_HREF.compound(compound.id),
      });
    }
  }

  if (types.includes("note")) {
    for (const note of listNotes({ family: opts.family })) {
      if (opts.relatedType && relatedNoteIds.size && !relatedNoteIds.has(note.id) && note.parentId !== opts.relatedId) {
        continue;
      }
      if (opts.relatedType && !relatedNoteIds.size && opts.relatedType !== "note") continue;
      const blob = `${note.name} ${note.id} ${note.description}`;
      if (q && !matches(blob)) continue;
      hits.push({
        type: "note",
        id: note.id,
        name: note.name,
        subtitle: note.level === 1 ? "Root flavor family" : "Flavor sub-note",
        familyId: rootFamilyId(note.id),
        href: ENTITY_HREF.note(note.id),
      });
    }
  }

  if (types.includes("technique")) {
    for (const technique of listTechniques({ category: opts.techniqueCategory })) {
      if (opts.relatedType && relatedTechniqueIds.size && !relatedTechniqueIds.has(technique.id)) continue;
      if (opts.relatedType && !relatedTechniqueIds.size && opts.relatedType !== "technique") continue;
      const blob = `${technique.name} ${technique.id} ${technique.category} ${technique.mechanism} ${technique.description}`;
      if (q && !matches(blob)) continue;
      hits.push({
        type: "technique",
        id: technique.id,
        name: technique.name,
        subtitle: technique.category,
        href: ENTITY_HREF.technique(technique.id),
      });
    }
  }

  if (q) {
    hits.sort((a, b) => {
      const ra = rankSearchHit(a, q);
      const rb = rankSearchHit(b, q);
      return ra - rb || a.name.localeCompare(b.name);
    });
  }
  return hits;
}

export const CLUSTERS: Record<string, { label: string; foodIds: string[] }> = {
  mediterranean: {
    label: "Mediterranean table",
    foodIds: ["tomato", "sweet-basil", "garlic", "extra-virgin-olive-oil", "parmigiano-reggiano", "oregano", "anchovy"],
  },
  roast: {
    label: "Roast & Maillard",
    foodIds: ["roasted-coffee", "dark-chocolate", "roasted-beef", "hazelnut", "browned-butter", "sourdough-bread"],
  },
  citrus: {
    label: "Citrus garden",
    foodIds: ["lemon", "lime", "orange", "grapefruit", "mint", "lemongrass", "ginger", "mango"],
  },
  ferment: {
    label: "Ferment & umami",
    foodIds: ["miso", "soy-sauce", "sake", "shiitake-mushroom", "kimchi", "salmon", "green-tea"],
  },
  sweet: {
    label: "Sweet kitchen",
    foodIds: ["strawberry", "vanilla-bean", "caramel", "maple-syrup", "honey", "dark-chocolate", "fig"],
  },
  ...beveragePresets(() => ALL_FOODS),
};

function clusterFoodIds(cluster: string): string[] {
  return CLUSTERS[cluster]?.foodIds ?? [];
}

export function graphData(opts: {
  types?: EntityType[];
  focusType?: EntityType;
  focusId?: string;
  hops?: number;
  cluster?: string;
}) {
  const types = new Set(opts.types?.length ? opts.types : (["food", "compound", "note"] as EntityType[]));
  const hops = Math.min(2, Math.max(1, opts.hops ?? 1));

  type Node = {
    id: string;
    entityType: EntityType;
    entityId: string;
    name: string;
    familyId: string | null;
    degree: number;
  };
  type Edge = { source: string; target: string; kind: string; weight: number };

  const nodes = new Map<string, Node>();
  const edges: Edge[] = [];
  const addNode = (entityType: EntityType, entityId: string, name: string, familyId: string | null) => {
    const id = `${entityType}:${entityId}`;
    if (!nodes.has(id)) nodes.set(id, { id, entityType, entityId, name, familyId, degree: 0 });
    return id;
  };

  if (types.has("food")) {
    for (const f of ALL_FOODS) addNode("food", f.id, f.name, dominantFamilyForFood(f.id));
  }
  if (types.has("compound")) {
    for (const c of ALL_COMPOUNDS) addNode("compound", c.id, c.name, dominantFamilyForCompound(c.id));
  }
  if (types.has("note")) {
    for (const n of ALL_NOTES) addNode("note", n.id, n.name, rootFamilyId(n.id));
  }
  if (types.has("technique")) {
    for (const t of ALL_TECHNIQUES) addNode("technique", t.id, t.name, null);
  }

  const maybeEdge = (a: string, b: string, kind: string, weight: number) => {
    if (nodes.has(a) && nodes.has(b)) {
      edges.push({ source: a, target: b, kind, weight });
      nodes.get(a)!.degree += 1;
      nodes.get(b)!.degree += 1;
    }
  };

  if (types.has("food") && types.has("compound")) {
    for (const row of FC_ALL) {
      const w = row.prominence === "primary" ? 3 : row.prominence === "secondary" ? 2 : 1;
      maybeEdge(`food:${row.foodId}`, `compound:${row.compoundId}`, "food-compound", w);
    }
  }
  if (types.has("compound") && types.has("note")) {
    for (const row of CFN_ALL) {
      maybeEdge(
        `compound:${row.compoundId}`,
        `note:${row.flavorNoteId}`,
        "compound-note",
        row.intensity === "primary" ? 2 : 1,
      );
    }
  }
  if (types.has("food") && types.has("technique")) {
    for (const row of FT_ALL) {
      maybeEdge(`food:${row.foodId}`, `technique:${row.techniqueId}`, "food-technique", 1);
    }
  }
  if (types.has("food")) {
    for (const row of FP_ALL) {
      maybeEdge(`food:${row.foodAId}`, `food:${row.foodBId}`, `pairing-${row.pairingType}`, row.sharedCompoundIds.length + 2);
    }
  }
  if (types.has("note")) {
    for (const n of ALL_NOTES) {
      if (n.parentId) maybeEdge(`note:${n.id}`, `note:${n.parentId}`, "note-parent", 1);
    }
  }

  let keep = new Set(nodes.keys());
  if (opts.focusType && opts.focusId) {
    const start = `${opts.focusType}:${opts.focusId}`;
    keep = new Set([start]);
    let frontier = [start];
    for (let h = 0; h < hops; h++) {
      const next: string[] = [];
      for (const edge of edges) {
        if (frontier.includes(edge.source) && !keep.has(edge.target)) {
          keep.add(edge.target);
          next.push(edge.target);
        }
        if (frontier.includes(edge.target) && !keep.has(edge.source)) {
          keep.add(edge.source);
          next.push(edge.source);
        }
      }
      frontier = next;
    }
  } else if (opts.cluster) {
    const clusterFoods = new Set(clusterFoodIds(opts.cluster).map((id) => `food:${id}`));
    keep = new Set(clusterFoods);
    const foodsOnly = types.has("food") && !types.has("compound") && !types.has("note") && !types.has("technique");
    for (const edge of edges) {
      const sourceSeed = clusterFoods.has(edge.source);
      const targetSeed = clusterFoods.has(edge.target);
      if (!sourceSeed && !targetSeed) continue;
      const other = sourceSeed ? edge.target : edge.source;
      if (other.startsWith("food:")) {
        if (foodsOnly) keep.add(other);
      } else {
        keep.add(other);
      }
    }
    if (types.has("note") && types.has("compound")) {
      const compounds = new Set([...keep].filter((id) => id.startsWith("compound:")));
      for (const edge of edges) {
        if (compounds.has(edge.source) && edge.target.startsWith("note:")) keep.add(edge.target);
        if (compounds.has(edge.target) && edge.source.startsWith("note:")) keep.add(edge.source);
      }
      let grew = true;
      while (grew) {
        grew = false;
        for (const edge of edges) {
          if (edge.kind !== "note-parent") continue;
          if (keep.has(edge.source) && edge.target.startsWith("note:") && !keep.has(edge.target)) {
            keep.add(edge.target);
            grew = true;
          }
          if (keep.has(edge.target) && edge.source.startsWith("note:") && !keep.has(edge.source)) {
            keep.add(edge.source);
            grew = true;
          }
        }
      }
    }
  }

  const filteredNodes = [...nodes.values()].filter((n) => keep.has(n.id));
  const filteredEdges = edges.filter((e) => keep.has(e.source) && keep.has(e.target));
  return { nodes: filteredNodes, edges: filteredEdges };
}

export const ASYMMETRIC_PRESETS = asymmetricMatrixPresets(() => ALL_FOODS);

export function matrixData(rowFoodIds: string[], colFoodIds?: string[]) {
  const rows = rowFoodIds.map((id) => getFood(id)).filter((f): f is Food => !!f);
  const isAsymmetric = Array.isArray(colFoodIds) && colFoodIds.length > 0;
  const cols = isAsymmetric
    ? colFoodIds.map((id) => getFood(id)).filter((f): f is Food => !!f)
    : rows;
  const allIds = [...new Set([...rows.map((f) => f.id), ...cols.map((f) => f.id)])];
  const compoundSets = new Map<string, Set<string>>();
  for (const id of allIds) {
    compoundSets.set(id, new Set((FC_BY_FOOD.get(id) ?? []).map((r) => r.compoundId)));
  }
  const cells = rows.map((rowFood) =>
    cols.map((colFood) => {
      const rowId = rowFood.id;
      const colId = colFood.id;
      if (rowId === colId) {
        return {
          rowId,
          colId,
          sharedCount: compoundSets.get(rowId)?.size ?? 0,
          affinityScore: 100,
          molecularScore: 100,
          isCurated: false,
          shared: [...(compoundSets.get(rowId) ?? [])].map((cid) => getCompound(cid)).filter(Boolean),
          pairing: null,
          avoid: null,
          self: true,
        };
      }
      const a = compoundSets.get(rowId) ?? new Set();
      const sharedIds = [...(compoundSets.get(colId) ?? [])].filter((cid) => a.has(cid));
      const pairing = getPairing(rowId, colId);
      const avoid = getAvoidPairing(rowId, colId);
      const molecularScore = sharedIds.length > 0 ? Math.min(82, 22 + sharedIds.length * 15) : 0;
      return {
        rowId,
        colId,
        sharedCount: sharedIds.length,
        affinityScore: computeMatrixAffinity(sharedIds.length, pairing),
        molecularScore,
        isCurated: Boolean(pairing),
        shared: sharedIds.map((cid) => getCompound(cid)).filter(Boolean),
        pairing,
        avoid,
        self: false,
      };
    }),
  );
  const enrich = (f: Food) => ({ ...f, familyId: dominantFamilyForFood(f.id) });
  const enrichedRows = rows.map(enrich);
  const enrichedCols = cols.map(enrich);
  return {
    mode: isAsymmetric ? ("asymmetric" as const) : ("symmetric" as const),
    foods: enrichedRows,
    rows: enrichedRows,
    cols: enrichedCols,
    cells,
  };
}

export function compareEntities(kind: "food" | "compound", ids: string[]) {
  const unique = [...new Set(ids)];
  const missing = unique.filter((id) => (kind === "food" ? !getFood(id) : !getCompound(id)));
  if (missing.length) {
    throw new Error(`Unknown ${kind} id${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`);
  }
  const capped = unique.slice(0, 6);
  if (kind === "food") {
    const items = capped.map((id) => getFoodDetail(id)).filter((d) => d != null);
    const compoundSets = items.map((d) => new Set(d.compounds.map((c) => c.compoundId)));
    const sharedIds =
      compoundSets.length === 0
        ? []
        : [...compoundSets[0]].filter((id) => compoundSets.every((s) => s.has(id)));
    return {
      kind,
      items: items.map((d) => ({
        id: d.food.id,
        name: d.food.name,
        kicker: d.food.category,
        dek: d.food.flavorProfile,
        description: d.food.description,
        familyId: d.dominantFamily,
        profile: d.profile,
        basicTastes: d.food.basicTastes,
        beverageStructure: d.food.beverageStructure,
        culinaryStructure: d.food.culinaryStructure,
        hospitalityMeta: d.food.hospitalityMeta,
        substitutions: d.food.substitutions,
        persistenceCurve: d.food.persistenceCurve,
        compounds: d.compounds.map((c) => ({
          ...c.compound!,
          sensoryTags: compoundSensoryTags(c.compound!),
        })),
        techniques: d.techniques.map((t) => t.technique!),
        customFields: d.customFields,
        source: d.food.source,
      })),
      sharedCompoundIds: sharedIds,
      pairings: items.flatMap((a, i) =>
        items.slice(i + 1).map((b) => {
          const pairing = getPairing(a.food.id, b.food.id);
          const avoid = getAvoidPairing(a.food.id, b.food.id);
          return {
            a: a.food.id,
            b: b.food.id,
            pairing,
            avoid,
            shared: sharedCompounds(a.food.id, b.food.id),
            bridges: pairing || avoid ? [] : computeBridgeSuggestions(a.food.id, b.food.id),
          };
        }),
      ),
    };
  }
  const items = capped.map((id) => getCompoundDetail(id)).filter((d) => d != null);
  const foodSets = items.map((d) => new Set(d.foods.map((f) => f.foodId)));
  const sharedFoods =
    foodSets.length === 0 ? [] : [...foodSets[0]].filter((id) => foodSets.every((s) => s.has(id)));
  return {
    kind,
    items: items.map((d) => ({
      id: d.compound.id,
      name: d.compound.name,
      kicker: d.compound.chemicalClass,
      dek: (d.compound.sensoryTags?.length ? d.compound.sensoryTags : d.compound.sensoryDescriptors).join(", "),
      description: d.compound.formula,
      familyId: d.dominantFamily,
      profile: d.profile,
      compounds: [{ ...d.compound, sensoryTags: compoundSensoryTags(d.compound) }],
      foods: d.foods.map((f) => f.food!),
      notes: d.notes.map((n) => n.note!),
      customFields: d.customFields,
      source: d.compound.source,
      formula: d.compound.formula,
      casNumber: d.compound.casNumber,
      pubchemCid: d.compound.pubchemCid,
      persistenceCurve: d.compound.persistenceCurve,
    })),
    sharedFoodIds: sharedFoods,
  };
}

export function catalogIndex() {
  return {
    foods: ALL_FOODS.map((f) => ({
      id: f.id,
      name: f.name,
      category: f.category,
      familyId: dominantFamilyForFood(f.id),
    })),
    compounds: ALL_COMPOUNDS.map((c) => ({
      id: c.id,
      name: c.name,
      formula: c.formula,
      casNumber: c.casNumber,
      familyId: dominantFamilyForCompound(c.id),
    })),
    notes: ALL_NOTES.map((n) => ({
      id: n.id,
      name: n.name,
      level: n.level,
      parentId: n.parentId,
      familyId: rootFamilyId(n.id),
    })),
    techniques: ALL_TECHNIQUES.map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
    })),
    counts: staticCounts(),
  };
}

export function familyBrowse() {
  return WHEEL_ORDER.map((id) => ({
    ...FAMILIES[id],
    foodCount: foodIdsForFamily(id).length,
    compoundCount: compoundIdsForFamily(id).length,
  }));
}

export function featuredStories() {
  const pairs = SPOTLIGHT_ROTATION;
  return pairs
    .map(([a, b]) => {
      const pairing = getPairing(a, b);
      const foodA = getFood(a);
      const foodB = getFood(b);
      if (!pairing || !foodA || !foodB) return null;
      const shared = pairing.sharedCompoundIds.map((id) => getCompound(id)).filter(Boolean);
      return {
        pairing,
        foodA,
        foodB,
        shared,
        familyA: dominantFamilyForFood(a),
        familyB: dominantFamilyForFood(b),
        artA: getFoodArt(a),
        artB: getFoodArt(b),
      };
    })
    .filter((x) => x != null);
}

// API-shaped helpers for static export client components
export function apiSearch(opts: Parameters<typeof searchCatalog>[0]) {
  const hits = searchCatalog(opts);
  return { hits: hits.slice(0, 200), total: hits.length };
}

export function apiCatalog() {
  return catalogIndex();
}

export function apiGraph(opts: Parameters<typeof graphData>[0]) {
  return { ...graphData(opts), clusters: CLUSTERS };
}

export function apiProfile(kind: "food" | "compound", id: string) {
  const entity = kind === "food" ? getFood(id) : getCompound(id);
  if (!entity) return null;
  return {
    entity,
    profile: flavorProfile(kind, id),
    foods: ALL_FOODS.map((f) => ({ id: f.id, name: f.name })),
    compounds: ALL_COMPOUNDS.map((c) => ({ id: c.id, name: c.name })),
  };
}

export function apiMatrix(opts: { ids?: string[]; rows?: string[]; cols?: string[]; preset?: string; mode?: "symmetric" | "asymmetric" }) {
  const mode = opts.mode === "asymmetric" || (opts.rows && opts.cols) || (opts.preset && ASYMMETRIC_PRESETS[opts.preset])
    ? "asymmetric"
    : "symmetric";
  const foodsIndex = ALL_FOODS.map((f) => ({
    id: f.id,
    name: f.name,
    category: f.category,
    familyId: dominantFamilyForFood(f.id),
    allergens: f.hospitalityMeta?.allergens ?? [],
  }));
  if (mode === "asymmetric") {
    let rowIds = opts.rows?.filter(Boolean) ?? [];
    let colIds = opts.cols?.filter(Boolean) ?? [];
    if ((!rowIds.length || !colIds.length) && opts.preset && ASYMMETRIC_PRESETS[opts.preset]) {
      rowIds = ASYMMETRIC_PRESETS[opts.preset].rowIds;
      colIds = ASYMMETRIC_PRESETS[opts.preset].colIds;
    }
    if (!rowIds.length && !colIds.length) {
      const def = ASYMMETRIC_PRESETS["dishes-x-wines"];
      rowIds = def.rowIds;
      colIds = def.colIds;
    }
    return {
      ...matrixData(rowIds, colIds),
      presets: CLUSTERS,
      asymmetricPresets: ASYMMETRIC_PRESETS,
      foodsIndex,
    };
  }
  let ids = opts.ids?.filter(Boolean) ?? [];
  if (!ids.length && opts.preset && CLUSTERS[opts.preset]) ids = CLUSTERS[opts.preset].foodIds;
  if (!ids.length && !opts.ids) ids = CLUSTERS.mediterranean.foodIds;
  return {
    ...matrixData(ids),
    presets: CLUSTERS,
    asymmetricPresets: ASYMMETRIC_PRESETS,
    foodsIndex,
  };
}

export function apiCompare(kind: "food" | "compound", ids: string[]) {
  return compareEntities(kind, ids);
}
