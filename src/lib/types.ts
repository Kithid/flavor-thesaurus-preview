export type Source = { name: string; url: string };

export type EntityType = "food" | "compound" | "note" | "technique";

export type BasicTastes = {
  sweet: number;
  sour: number;
  salty: number;
  bitter: number;
  umami: number;
  pungent: number;
};

export type FoodSubstitution = {
  substitute: string;
  foodId?: string;
  note: string;
};

export type PersistenceCurvePoint = { t: number; intensity: number };

export type PersistenceCurve = {
  onsetSeconds: number;
  peakSeconds: number;
  lingerSeconds: number;
  points: PersistenceCurvePoint[];
  precision: "literature-averaged" | "typical-estimate";
  finishLabel: "Flash" | "Short" | "Medium" | "Long" | "Extended";
  note: string;
  source?: string;
};


export type OralRegion =
  | "fungiform"
  | "foliate"
  | "circumvallate"
  | "trigeminal-mucosa"
  | "soft-palate";

export type ReceptorPathway =
  | "gustatory"
  | "chemesthetic"
  | "astringency"
  | "olfactory";

export type ReceptorId =
  | "T1R2/T1R3"
  | "T1R1/T1R3"
  | "OTOP1"
  | "ENaC"
  | "TAS2R"
  | "TRPV1"
  | "TRPM8"
  | "TRPA1"
  | "TRPV3"
  | "PRP-Astringency"
  | "OR";

export type CompoundReceptorTarget = {
  receptor: ReceptorId;
  pathway: ReceptorPathway;
  subtypes?: string[];
  sensation: string;
  potency: "primary" | "secondary" | "trace";
  primaryRegions: OralRegion[];
  note: string;
  source?: string;
};


export type BeverageStructure = {
  abv?: number | string | null;
  acidity?: string | number;
  tannin?: string | number;
  body?: string;
  residualSugar?: string | number;
  rs?: string | number;
  oak?: string;
  carbonation?: string;
  servingTempC?: string | number;
  servingTemp?: string;
  cocktailRole?: string;
  glassware?: string;
  [key: string]: unknown;
};

export type CulinaryStructure = {
  fat?: string | number;
  texture?: string | string[];
  seasonality?: string | string[];
  saltLevel?: string | number;
  heatTolerance?: string;
  [key: string]: unknown;
};

export type HospitalityMeta = {
  allergens?: string[];
  dietary?: string[];
  stations?: string[];
  serviceTags?: string[];
  menuRole?: string;
  costTier?: string;
  [key: string]: unknown;
};

export type AvoidPairing = {
  id?: string;
  foodAId: string;
  foodBId: string;
  severity?: "high" | "medium" | "low" | "caution" | "avoid" | string;
  clashType?: string;
  reason?: string;
  rationale?: string;
  mechanism?: string;
  mitigation?: string;
  source?: Source | string;
};

export type Food = {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  flavorProfile: string;
  description: string;
  source: Source;
  basicTastes?: BasicTastes;
  sensoryOverrides?: Record<string, number>;
  directFlavorNoteIds?: string[];
  dosageGuidance?: string;
  substitutions?: FoodSubstitution[];
  persistenceCurve?: PersistenceCurve;
  receptorOverrides?: Partial<Record<ReceptorId, number>>;
  beverageStructure?: BeverageStructure;
  culinaryStructure?: CulinaryStructure;
  hospitalityMeta?: HospitalityMeta;
};

export type CompoundSolubility = {
  water: string | number;
  ethanol: string | number;
  fat: string | number;
  note?: string;
};

export type CompoundVolatility = {
  level: string;
  boilingPointC?: number | string;
  heatNote: string;
};

export type CompoundOdorThreshold = {
  potency: string;
  note: string;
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
  sensoryTags?: string[];
  solubility?: CompoundSolubility;
  volatility?: CompoundVolatility;
  odorThreshold?: CompoundOdorThreshold;
  persistenceCurve?: PersistenceCurve;
  receptors?: CompoundReceptorTarget[];
};

export type FlavorNote = {
  id: string;
  name: string;
  level: 1 | 2;
  parentId: string | null;
  description: string;
  source: Source;
};

export type TechniqueParameters = {
  temp?: string;
  time?: string;
  phOrSalinity?: string;
  solventOrMedium?: string;
  thermalMode?: string;
};

export type Technique = {
  id: string;
  name: string;
  category: string;
  mechanism: string;
  description: string;
  source: Source;
  parameters?: TechniqueParameters;
  relatedCompoundIds?: string[];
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

export type PairingTier = "classic" | "unexpected" | "bridge";

export type FoodPairing = {
  foodAId: string;
  foodBId: string;
  pairingType: "harmonic" | "contrasting" | "bridge";
  sharedCompoundIds: string[];
  rationale: string;
  source: Source;
  tier?: PairingTier;
  affinityScore?: number;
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
  sensoryTags?: string[];
  category?: string;
  href: string;
};

export type BridgeSuggestion = {
  foodId: string;
  name: string;
  familyId: string | null;
  reason: string;
  score: number;
  sharedWithA: string[];
  sharedWithB: string[];
  pairedWithA: boolean;
  pairedWithB: boolean;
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
  "Wine",
  "Beer",
  "Spirits & Liqueurs",
  "Non-Alcoholic Beverages",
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
