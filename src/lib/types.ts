export type Source = { name: string; url: string };

export type EntityType = "food" | "compound" | "note" | "technique";

export type Food = {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  flavorProfile: string;
  description: string;
  source: Source;
};

export type Compound = {
  id: string;
  name: string;
  chemicalClass: string;
  casNumber: string;
  formula: string;
  pubchemCid: number | null;
  sensoryDescriptors: string[];
  source: Source;
};

export type FlavorNote = {
  id: string;
  name: string;
  level: 1 | 2;
  parentId: string | null;
  description: string;
  source: Source;
};

export type Technique = {
  id: string;
  name: string;
  category: string;
  mechanism: string;
  description: string;
  source: Source;
};

export type FoodCompound = {
  foodId: string;
  compoundId: string;
  prominence: "primary" | "secondary" | "trace";
  note: string;
  source: Source;
};

export type CompoundFlavorNote = {
  compoundId: string;
  flavorNoteId: string;
  intensity: "primary" | "secondary";
  source: Source;
};

export type FoodTechnique = {
  foodId: string;
  techniqueId: string;
  effect: string;
  source: Source;
};

export type FoodPairing = {
  foodAId: string;
  foodBId: string;
  pairingType: "harmonic" | "contrasting" | "bridge";
  sharedCompoundIds: string[];
  rationale: string;
  source: Source;
};

export type CustomFieldType = "text" | "tags" | "number" | "rating" | "link" | "note";

export type CustomFieldDef = {
  id: string;
  entityType: EntityType | "all";
  entityId: string | null;
  key: string;
  label: string;
  fieldType: CustomFieldType;
  createdAt: string;
};

export type CustomFieldValue = {
  fieldId: string;
  entityType: EntityType;
  entityId: string;
  value: unknown;
  def: CustomFieldDef;
};

export type FamilyScore = {
  familyId: string;
  name: string;
  score: number;
  notes: { id: string; name: string; score: number }[];
  compounds: { id: string; name: string; formula: string }[];
};

export type SearchHit = {
  type: EntityType;
  id: string;
  name: string;
  subtitle: string;
  familyId?: string | null;
  formula?: string;
  casNumber?: string;
  href: string;
};

export const FOOD_CATEGORIES = [
  "Fruits",
  "Vegetables",
  "Herbs",
  "Spices",
  "Dairy & Eggs",
  "Meats & Seafood",
  "Nuts & Seeds",
  "Grains & Legumes",
  "Fermented & Condiments",
  "Sweets & Chocolates",
  "Beverages & Aromatics",
  "Oils & Fats",
] as const;

export const ENTITY_HREF: Record<EntityType, (id: string) => string> = {
  food: (id) => `/foods/${id}`,
  compound: (id) => `/compounds/${id}`,
  note: (id) => `/notes/${id}`,
  technique: (id) => `/techniques/${id}`,
};

export const ENTITY_LABEL: Record<EntityType, string> = {
  food: "Food",
  compound: "Compound",
  note: "Flavor note",
  technique: "Technique",
};
