import seedData from "../../data/seed-data.json";
import { FAMILIES, isFamilyId, WHEEL_ORDER, type FamilyId } from "./families";
import type {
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
  };
};

const dataset = seedData as unknown as SeedDataset;

function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

// Pre-sorted entity arrays (matching SQL ORDER BY)
const ALL_FOODS: Food[] = [...dataset.foods].sort((a, b) => a.name.localeCompare(b.name));
const ALL_COMPOUNDS: Compound[] = [...dataset.compounds].sort((a, b) => a.name.localeCompare(b.name));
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
    const q = filters.q.toLowerCase();
    rows = rows.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.flavorProfile.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.subcategory.toLowerCase().includes(q),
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
    const q = filters.q.toLowerCase();
    rows = rows.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.formula.toLowerCase().includes(q) ||
        c.casNumber.toLowerCase().includes(q) ||
        c.chemicalClass.toLowerCase().includes(q) ||
        c.sensoryDescriptors.some((d) => d.toLowerCase().includes(q)),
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
    const q = filters.q.toLowerCase();
    rows = rows.filter(
      (n) => n.name.toLowerCase().includes(q) || n.description.toLowerCase().includes(q),
    );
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
    const q = filters.q.toLowerCase();
    rows = rows.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.mechanism.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q),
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
  const ids = new Set<string>();
  for (const noteId of noteIds) {
    for (const link of CFN_BY_NOTE.get(noteId) ?? []) ids.add(link.compoundId);
  }
  return [...ids];
}

export function foodIdsForFamily(familyId: string): string[] {
  const compoundIds = compoundIdsForFamily(familyId);
  const ids = new Set<string>();
  for (const cid of compoundIds) {
    for (const link of FC_BY_COMPOUND.get(cid) ?? []) ids.add(link.foodId);
  }
  return [...ids];
}

const DOMINANT_FOOD_CACHE = new Map<string, FamilyId | null>();
export function dominantFamilyForFood(foodId: string): FamilyId | null {
  if (DOMINANT_FOOD_CACHE.has(foodId)) return DOMINANT_FOOD_CACHE.get(foodId)!;
  const profile = flavorProfile("food", foodId);
  const top = [...profile].sort((a, b) => b.score - a.score)[0];
  const res = top && top.score > 0 && isFamilyId(top.familyId) ? top.familyId : null;
  DOMINANT_FOOD_CACHE.set(foodId, res);
  return res;
}

const DOMINANT_COMPOUND_CACHE = new Map<string, FamilyId | null>();
export function dominantFamilyForCompound(compoundId: string): FamilyId | null {
  if (DOMINANT_COMPOUND_CACHE.has(compoundId)) return DOMINANT_COMPOUND_CACHE.get(compoundId)!;
  const links = [...(CFN_BY_COMPOUND.get(compoundId) ?? [])].sort(
    (a, b) => INTENSITY_WEIGHT[b.intensity] - INTENSITY_WEIGHT[a.intensity],
  );
  let res: FamilyId | null = null;
  for (const link of links) {
    const root = rootFamilyId(link.flavorNoteId);
    if (root) {
      res = root;
      break;
    }
  }
  DOMINANT_COMPOUND_CACHE.set(compoundId, res);
  return res;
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
    const links = CFN_BY_COMPOUND.get(compoundId) ?? [];
    for (const link of links) {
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

  if (kind === "food") {
    for (const link of FC_BY_FOOD.get(id) ?? []) {
      add(link.compoundId, PROMINENCE_WEIGHT[link.prominence] ?? 1);
    }
  } else {
    add(id, 3);
  }

  const max = Math.max(1, ...[...scores.values()].map((s) => s.score));
  return WHEEL_ORDER.map((familyId) => {
    const bucket = scores.get(familyId)!;
    return {
      familyId,
      name: FAMILIES[familyId].name,
      score: bucket.score / max,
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
  return {
    food,
    compounds,
    techniques,
    pairings,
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
  const children =
    note.level === 1 ? listNotes({ family: note.id }).filter((n) => n.level === 2) : [];
  const parent = note.parentId ? getNote(note.parentId) : null;
  const noteIds = note.level === 1 ? [note.id, ...children.map((c) => c.id)] : [note.id];
  const compoundLinks: CompoundFlavorNote[] = [];
  for (const nid of noteIds) {
    for (const link of CFN_BY_NOTE.get(nid) ?? []) compoundLinks.push(link);
  }
  const compounds = compoundLinks
    .map((link) => ({ ...link, compound: getCompound(link.compoundId) }))
    .filter((x) => x.compound);
  const compoundIds = [...new Set(compoundLinks.map((l) => l.compoundId))];
  const foodIdSet = new Set<string>();
  for (const cid of compoundIds) {
    for (const link of FC_BY_COMPOUND.get(cid) ?? []) foodIdSet.add(link.foodId);
  }
  const foods = [...foodIdSet].map((fid) => getFood(fid)).filter((f): f is Food => !!f);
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
  return {
    technique,
    foods,
    customFields: [] as CustomFieldValue[],
  };
}

export function sharedCompounds(foodA: string, foodB: string) {
  const a = new Set((FC_BY_FOOD.get(foodA) ?? []).map((r) => r.compoundId));
  const b = (FC_BY_FOOD.get(foodB) ?? []).map((r) => r.compoundId);
  return b
    .filter((id) => a.has(id))
    .map((id) => getCompound(id))
    .filter((c): c is Compound => !!c);
}

export function getPairing(foodA: string, foodB: string) {
  const [a, b] = orderedPair(foodA, foodB);
  return FP_BY_PAIR.get(`${a}::${b}`) ?? null;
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
  const q = (opts.q ?? "").trim().toLowerCase();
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

  const matches = (text: string) => !q || text.toLowerCase().includes(q);

  if (types.includes("food")) {
    for (const food of listFoods({ category: opts.category, family: opts.family })) {
      if (opts.relatedType && relatedFoodIds.size && !relatedFoodIds.has(food.id) && food.id !== opts.relatedId) {
        continue;
      }
      if (opts.relatedType && !relatedFoodIds.size && opts.relatedType !== "food") continue;
      const blob = `${food.name} ${food.category} ${food.subcategory} ${food.flavorProfile} ${food.description}`;
      if (!matches(blob) && !(opts.relatedType && relatedFoodIds.has(food.id))) continue;
      if (q && !matches(blob) && opts.relatedType) {
        // keep related foods even if text doesn't match when browsing a related entity
      } else if (!matches(blob)) continue;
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
      const blob = `${compound.name} ${compound.formula} ${compound.casNumber} ${compound.chemicalClass} ${compound.sensoryDescriptors.join(" ")}`;
      if (!matches(blob) && !(opts.relatedType && relatedCompoundIds.has(compound.id) && !q)) continue;
      if (q && !matches(blob)) continue;
      hits.push({
        type: "compound",
        id: compound.id,
        name: compound.name,
        subtitle: compound.chemicalClass,
        familyId: dominantFamilyForCompound(compound.id),
        formula: compound.formula,
        casNumber: compound.casNumber,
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
      const blob = `${note.name} ${note.description}`;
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
      const blob = `${technique.name} ${technique.category} ${technique.mechanism} ${technique.description}`;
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
      const as = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const bs = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      return as - bs || a.name.localeCompare(b.name);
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
  if (types.has("food") && !types.has("compound")) {
    for (const row of FP_ALL) {
      maybeEdge(`food:${row.foodAId}`, `food:${row.foodBId}`, row.pairingType, row.sharedCompoundIds.length + 1);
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

export function matrixData(foodIds: string[]) {
  const foods = foodIds.map((id) => getFood(id)).filter((f): f is Food => !!f);
  const ids = foods.map((f) => f.id);
  const compoundSets = new Map<string, Set<string>>();
  for (const id of ids) {
    compoundSets.set(id, new Set((FC_BY_FOOD.get(id) ?? []).map((r) => r.compoundId)));
  }
  const cells = ids.map((rowId) =>
    ids.map((colId) => {
      if (rowId === colId) {
        return {
          rowId,
          colId,
          sharedCount: compoundSets.get(rowId)?.size ?? 0,
          shared: [...(compoundSets.get(rowId) ?? [])].map((cid) => getCompound(cid)).filter(Boolean),
          pairing: null,
          self: true,
        };
      }
      const a = compoundSets.get(rowId) ?? new Set();
      const sharedIds = [...(compoundSets.get(colId) ?? [])].filter((cid) => a.has(cid));
      return {
        rowId,
        colId,
        sharedCount: sharedIds.length,
        shared: sharedIds.map((cid) => getCompound(cid)).filter(Boolean),
        pairing: getPairing(rowId, colId),
        self: false,
      };
    }),
  );
  return {
    foods: foods.map((f) => ({ ...f, familyId: dominantFamilyForFood(f.id) })),
    cells,
  };
}

export function compareEntities(kind: "food" | "compound", ids: string[]) {
  const unique = [...new Set(ids)];
  const missing = unique.filter((id) => (kind === "food" ? !getFood(id) : !getCompound(id)));
  if (missing.length) {
    throw new Error(`Unknown ${kind} id${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`);
  }
  const capped = unique.slice(0, 4);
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
        compounds: d.compounds.map((c) => c.compound!),
        techniques: d.techniques.map((t) => t.technique!),
        customFields: d.customFields,
        source: d.food.source,
      })),
      sharedCompoundIds: sharedIds,
      pairings: items.flatMap((a, i) =>
        items.slice(i + 1).map((b) => ({
          a: a.food.id,
          b: b.food.id,
          pairing: getPairing(a.food.id, b.food.id),
          shared: sharedCompounds(a.food.id, b.food.id),
        })),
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
      dek: d.compound.sensoryDescriptors.join(", "),
      description: d.compound.formula,
      familyId: d.dominantFamily,
      profile: d.profile,
      compounds: [d.compound],
      foods: d.foods.map((f) => f.food!),
      notes: d.notes.map((n) => n.note!),
      customFields: d.customFields,
      source: d.compound.source,
      formula: d.compound.formula,
      casNumber: d.compound.casNumber,
      pubchemCid: d.compound.pubchemCid,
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
  const pairs = [
    ["strawberry", "sweet-basil"],
    ["black-pepper", "red-wine"],
    ["dark-chocolate", "hazelnut"],
  ] as const;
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
      };
    })
    .filter((x) => x != null);
}

// API-shaped helpers for client components in static export mode
export function apiSearch(opts: Parameters<typeof searchCatalog>[0]) {
  const hits = searchCatalog(opts);
  return { hits: hits.slice(0, 200), total: hits.length };
}

export function apiCatalog() {
  return { ...catalogIndex(), families: familyBrowse() };
}

export function apiGraph(opts: Parameters<typeof graphData>[0]) {
  return { ...graphData(opts), clusters: CLUSTERS };
}

export function apiProfile(kind: "food" | "compound", id: string) {
  const entity = kind === "food" ? getFood(id) : getCompound(id);
  if (!entity) return null;
  return {
    kind,
    entity,
    profile: flavorProfile(kind, id),
    foods: ALL_FOODS.map((f) => ({ id: f.id, name: f.name })),
    compounds: ALL_COMPOUNDS.map((c) => ({ id: c.id, name: c.name, formula: c.formula })),
  };
}

export function apiMatrix(opts: { ids?: string[]; preset?: string }) {
  let ids = opts.ids?.filter(Boolean) ?? [];
  if (!ids.length && opts.preset && CLUSTERS[opts.preset]) ids = CLUSTERS[opts.preset].foodIds;
  if (!ids.length) ids = CLUSTERS.mediterranean.foodIds;
  return {
    ...matrixData(ids),
    presets: CLUSTERS,
    foodsIndex: ALL_FOODS.map((f) => ({ id: f.id, name: f.name, category: f.category })),
  };
}

export function apiCompare(kind: "food" | "compound", ids: string[]) {
  if (ids.length < 2) {
    throw new Error("Choose 2 to 4 entities.");
  }
  return compareEntities(kind, ids);
}
