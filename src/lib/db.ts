import { cleanCurve, isPersistenceCurve } from "./persistence";
import type { PersistenceCurve } from "./types";
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  AvoidPairing,
  BasicTastes,
  BeverageStructure,
  Compound,
  CompoundFlavorNote,
  CompoundOdorThreshold,
  CompoundReceptorTarget,
  ReceptorId,
  CompoundSolubility,
  CompoundVolatility,
  CustomFieldDef,
  CustomFieldType,
  CustomFieldValue,
  EntityType,
  FlavorNote,
  Food,
  FoodCompound,
  FoodPairing,
  FoodSubstitution,
  CulinaryStructure,
  FoodTechnique,
  HospitalityMeta,
  PairingTier,
  Source,
  Technique,
  TechniqueParameters,
} from "./types";

type SeedFile = {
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

let db: DatabaseSync | null = null;

export function dataDir(): string {
  if (process.env.FLAVOR_DATA_DIR) return process.env.FLAVOR_DATA_DIR;
  const persistent = "/data";
  try {
    if (fs.existsSync(persistent) && fs.statSync(persistent).isDirectory()) {
      fs.accessSync(persistent, fs.constants.W_OK);
      return persistent;
    }
  } catch {
    // Fall through to the local data directory.
  }
  return path.join(process.cwd(), ".data");
}

export function dbPath(): string {
  return path.join(dataDir(), "flavor-thesaurus.sqlite");
}

function seedPath(): string {
  return path.join(process.cwd(), "data", "seed-data.json");
}

function src(row: Record<string, unknown>): Source {
  return {
    name: String(row.source_name ?? ""),
    url: String(row.source_url ?? ""),
  };
}

function parseJson<T>(raw: unknown): T | undefined {
  if (raw == null || raw === "") return undefined;
  try {
    return JSON.parse(String(raw)) as T;
  } catch {
    return undefined;
  }
}

function ensureColumn(database: DatabaseSync, table: string, column: string, definition: string) {
  const cols = database.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    try {
      database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    } catch (err) {
      // Another build worker may have added it concurrently.
      if (!String((err as Error)?.message ?? err).includes("duplicate column")) throw err;
    }
  }
}

export function getDb(): DatabaseSync {
  if (db) return db;
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  db = new DatabaseSync(dbPath());
  db.exec("PRAGMA busy_timeout = 15000;");
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db);
  db.exec("PRAGMA foreign_keys = ON;");
  seedIfEmpty(db);
  return db;
}

export function rowExists(table: "foods" | "compounds" | "flavor_notes" | "techniques", id: string): boolean {
  if (!id) return false;
  return !!getDb().prepare(`SELECT id FROM ${table} WHERE id = ?`).get(id);
}

function migrate(database: DatabaseSync) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS foods (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      subcategory TEXT NOT NULL DEFAULT '',
      flavor_profile TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      source_name TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      basic_tastes_json TEXT,
      persistence_curve_json TEXT,
      sensory_overrides_json TEXT,
      direct_flavor_note_ids_json TEXT,
      dosage_guidance TEXT,
      substitutions_json TEXT,
      receptor_overrides_json TEXT
    );
    CREATE TABLE IF NOT EXISTS compounds (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      chemical_class TEXT NOT NULL DEFAULT '',
      cas_number TEXT NOT NULL DEFAULT '',
      formula TEXT NOT NULL DEFAULT '',
      pubchem_cid INTEGER,
      sensory_descriptors TEXT NOT NULL DEFAULT '[]',
      source_name TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      sensory_tags_json TEXT,
      solubility_json TEXT,
      volatility_json TEXT,
      odor_threshold_json TEXT,
      persistence_curve_json TEXT,
      receptors_json TEXT
    );
    CREATE TABLE IF NOT EXISTS flavor_notes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      level INTEGER NOT NULL,
      parent_id TEXT,
      description TEXT NOT NULL DEFAULT '',
      source_name TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS techniques (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      mechanism TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      source_name TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      parameters_json TEXT,
      related_compound_ids_json TEXT
    );
    CREATE TABLE IF NOT EXISTS food_compounds (
      food_id TEXT NOT NULL,
      compound_id TEXT NOT NULL,
      prominence TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      source_name TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (food_id, compound_id)
    );
    CREATE TABLE IF NOT EXISTS compound_flavor_notes (
      compound_id TEXT NOT NULL,
      flavor_note_id TEXT NOT NULL,
      intensity TEXT NOT NULL,
      source_name TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (compound_id, flavor_note_id)
    );
    CREATE TABLE IF NOT EXISTS food_techniques (
      food_id TEXT NOT NULL,
      technique_id TEXT NOT NULL,
      effect TEXT NOT NULL DEFAULT '',
      source_name TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (food_id, technique_id)
    );
    CREATE TABLE IF NOT EXISTS food_pairings (
      food_a_id TEXT NOT NULL,
      food_b_id TEXT NOT NULL,
      pairing_type TEXT NOT NULL,
      shared_compound_ids TEXT NOT NULL DEFAULT '[]',
      rationale TEXT NOT NULL DEFAULT '',
      source_name TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      tier TEXT,
      affinity_score REAL,
      PRIMARY KEY (food_a_id, food_b_id)
    );
    CREATE TABLE IF NOT EXISTS avoid_pairings (
      food_a_id TEXT NOT NULL,
      food_b_id TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'high',
      clash_type TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      mitigation TEXT NOT NULL DEFAULT '',
      source_name TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (food_a_id, food_b_id)
    );
    CREATE TABLE IF NOT EXISTS custom_field_defs (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      key TEXT NOT NULL,
      label TEXT NOT NULL,
      field_type TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS custom_field_values (
      field_id TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      value_json TEXT NOT NULL,
      PRIMARY KEY (field_id, entity_type, entity_id)
    );
    CREATE TABLE IF NOT EXISTS import_previews (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_foods_category ON foods(category);
    CREATE INDEX IF NOT EXISTS idx_fc_compound ON food_compounds(compound_id);
    CREATE INDEX IF NOT EXISTS idx_cfn_note ON compound_flavor_notes(flavor_note_id);
    CREATE INDEX IF NOT EXISTS idx_ft_tech ON food_techniques(technique_id);
  `);

  // Backward-compatible v1.1 column migrations for existing databases
  ensureColumn(database, "foods", "basic_tastes_json", "TEXT");
  ensureColumn(database, "foods", "persistence_curve_json", "TEXT");
  ensureColumn(database, "compounds", "persistence_curve_json", "TEXT");
  ensureColumn(database, "foods", "sensory_overrides_json", "TEXT");
  ensureColumn(database, "foods", "direct_flavor_note_ids_json", "TEXT");
  ensureColumn(database, "foods", "dosage_guidance", "TEXT");
  ensureColumn(database, "foods", "substitutions_json", "TEXT");

  ensureColumn(database, "compounds", "sensory_tags_json", "TEXT");
  ensureColumn(database, "compounds", "solubility_json", "TEXT");
  ensureColumn(database, "compounds", "volatility_json", "TEXT");
  ensureColumn(database, "compounds", "odor_threshold_json", "TEXT");
  ensureColumn(database, "foods", "receptor_overrides_json", "TEXT");
  ensureColumn(database, "foods", "beverage_structure_json", "TEXT");
  ensureColumn(database, "foods", "culinary_structure_json", "TEXT");
  ensureColumn(database, "foods", "hospitality_meta_json", "TEXT");
  ensureColumn(database, "compounds", "receptors_json", "TEXT");

  ensureColumn(database, "food_pairings", "tier", "TEXT");
  ensureColumn(database, "food_pairings", "affinity_score", "REAL");

  ensureColumn(database, "techniques", "parameters_json", "TEXT");
  ensureColumn(database, "techniques", "related_compound_ids_json", "TEXT");
}

function seedIfEmpty(database: DatabaseSync) {
  const row = database.prepare("SELECT COUNT(*) AS n FROM foods").get() as { n: number };
  if (Number(row.n) > 0) return;
  const raw = fs.readFileSync(seedPath(), "utf8");
  const seed = JSON.parse(raw) as SeedFile;
  database.exec("BEGIN IMMEDIATE");
  try {
    const check = database.prepare("SELECT COUNT(*) AS n FROM foods").get() as { n: number };
    if (Number(check.n) > 0) {
      database.exec("COMMIT");
      return;
    }
    insertSeed(database, seed);
    database
      .prepare("INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)")
      .run("seeded_at", new Date().toISOString());
    database
      .prepare("INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)")
      .run("schema_version", "1.4.0");
    database.exec("COMMIT");
  } catch (err) {
    database.exec("ROLLBACK");
    throw err;
  }
}

function validCurve(c: unknown): c is PersistenceCurve {
  return isPersistenceCurve(c);
}

function parseCurve(raw: unknown): PersistenceCurve | undefined {
  const v = parseJson<PersistenceCurve>(raw);
  return isPersistenceCurve(v) ? cleanCurve(v) : undefined;
}

function insertSeed(database: DatabaseSync, seed: SeedFile) {
  const foodStmt = database.prepare(
    `INSERT INTO foods(
      id, name, category, subcategory, flavor_profile, description, source_name, source_url,
      basic_tastes_json, sensory_overrides_json, direct_flavor_note_ids_json, dosage_guidance, substitutions_json, persistence_curve_json, receptor_overrides_json,
      beverage_structure_json, culinary_structure_json, hospitality_meta_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const f of seed.foods) {
    foodStmt.run(
      f.id,
      f.name,
      f.category,
      f.subcategory,
      f.flavorProfile,
      f.description,
      f.source.name,
      f.source.url,
      f.basicTastes ? JSON.stringify(f.basicTastes) : null,
      f.sensoryOverrides ? JSON.stringify(f.sensoryOverrides) : null,
      f.directFlavorNoteIds ? JSON.stringify(f.directFlavorNoteIds) : null,
      f.dosageGuidance ?? null,
      f.substitutions ? JSON.stringify(f.substitutions) : null,
      validCurve(f.persistenceCurve) ? JSON.stringify(f.persistenceCurve) : null,
      f.receptorOverrides ? JSON.stringify(f.receptorOverrides) : null,
      f.beverageStructure ? JSON.stringify(f.beverageStructure) : null,
      f.culinaryStructure ? JSON.stringify(f.culinaryStructure) : null,
      f.hospitalityMeta ? JSON.stringify(f.hospitalityMeta) : null,
    );
  }
  const compoundStmt = database.prepare(
    `INSERT INTO compounds(
      id, name, chemical_class, cas_number, formula, pubchem_cid, sensory_descriptors, source_name, source_url,
      sensory_tags_json, solubility_json, volatility_json, odor_threshold_json, persistence_curve_json, receptors_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const c of seed.compounds) {
    compoundStmt.run(
      c.id,
      c.name,
      c.chemicalClass,
      c.casNumber,
      c.formula,
      c.pubchemCid,
      JSON.stringify(c.sensoryDescriptors ?? []),
      c.source.name,
      c.source.url,
      c.sensoryTags ? JSON.stringify(c.sensoryTags) : null,
      c.solubility ? JSON.stringify(c.solubility) : null,
      c.volatility ? JSON.stringify(c.volatility) : null,
      c.odorThreshold ? JSON.stringify(c.odorThreshold) : null,
      validCurve(c.persistenceCurve) ? JSON.stringify(c.persistenceCurve) : null,
      c.receptors ? JSON.stringify(c.receptors) : null,
    );
  }
  const noteStmt = database.prepare(
    `INSERT INTO flavor_notes(id, name, level, parent_id, description, source_name, source_url)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const n of seed.flavorNotes) {
    noteStmt.run(n.id, n.name, n.level, n.parentId, n.description, n.source.name, n.source.url);
  }
  const techStmt = database.prepare(
    `INSERT INTO techniques(
      id, name, category, mechanism, description, source_name, source_url,
      parameters_json, related_compound_ids_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const t of seed.techniques) {
    techStmt.run(
      t.id,
      t.name,
      t.category,
      t.mechanism,
      t.description,
      t.source.name,
      t.source.url,
      t.parameters ? JSON.stringify(t.parameters) : null,
      t.relatedCompoundIds ? JSON.stringify(t.relatedCompoundIds) : null,
    );
  }
  const fcStmt = database.prepare(
    `INSERT INTO food_compounds(food_id, compound_id, prominence, note, source_name, source_url)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const r of seed.relationships.foodCompounds) {
    fcStmt.run(r.foodId, r.compoundId, r.prominence, r.note, r.source.name, r.source.url);
  }
  const cfnStmt = database.prepare(
    `INSERT INTO compound_flavor_notes(compound_id, flavor_note_id, intensity, source_name, source_url)
     VALUES (?, ?, ?, ?, ?)`,
  );
  for (const r of seed.relationships.compoundFlavorNotes) {
    cfnStmt.run(r.compoundId, r.flavorNoteId, r.intensity, r.source.name, r.source.url);
  }
  const ftStmt = database.prepare(
    `INSERT INTO food_techniques(food_id, technique_id, effect, source_name, source_url)
     VALUES (?, ?, ?, ?, ?)`,
  );
  for (const r of seed.relationships.foodTechniques) {
    ftStmt.run(r.foodId, r.techniqueId, r.effect, r.source.name, r.source.url);
  }
  const pairStmt = database.prepare(
    `INSERT INTO food_pairings(
      food_a_id, food_b_id, pairing_type, shared_compound_ids, rationale, source_name, source_url,
      tier, affinity_score
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const r of seed.relationships.foodPairings) {
    const [a, b] = orderedPair(r.foodAId, r.foodBId);
    pairStmt.run(
      a,
      b,
      r.pairingType,
      JSON.stringify(r.sharedCompoundIds ?? []),
      r.rationale,
      r.source.name,
      r.source.url,
      r.tier ?? null,
      typeof r.affinityScore === "number" ? r.affinityScore : null,
    );
  }
  const avoids = seed.avoidPairings ?? seed.relationships?.avoidPairings ?? [];
  if (avoids.length > 0) {
    const avoidStmt = database.prepare(
      `INSERT OR REPLACE INTO avoid_pairings(
        food_a_id, food_b_id, severity, clash_type, reason, mitigation, source_name, source_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const r of avoids) {
      const [a, b] = orderedPair(r.foodAId, r.foodBId);
      const srcName = typeof r.source === "string" ? r.source : (r.source?.name ?? "");
      const srcUrl = typeof r.source === "string" ? "" : (r.source?.url ?? "");
      avoidStmt.run(
        a,
        b,
        String(r.severity ?? "high"),
        String(r.clashType ?? (r as Record<string, unknown>).structuralCause ?? ""),
        String(r.reason ?? r.rationale ?? r.mechanism ?? ""),
        String(r.mitigation ?? ""),
        srcName,
        srcUrl,
      );
    }
  }
}

export function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function mapFood(row: Record<string, unknown>): Food {
  return {
    id: String(row.id),
    name: String(row.name),
    category: String(row.category ?? ""),
    subcategory: String(row.subcategory ?? ""),
    flavorProfile: String(row.flavor_profile ?? ""),
    description: String(row.description ?? ""),
    source: src(row),
    basicTastes: parseJson<BasicTastes>(row.basic_tastes_json),
    sensoryOverrides: parseJson<Record<string, number>>(row.sensory_overrides_json),
    directFlavorNoteIds: parseJson<string[]>(row.direct_flavor_note_ids_json),
    dosageGuidance: row.dosage_guidance == null || row.dosage_guidance === "" ? undefined : String(row.dosage_guidance),
    substitutions: parseJson<FoodSubstitution[]>(row.substitutions_json),
    persistenceCurve: parseCurve(row.persistence_curve_json),
    receptorOverrides: parseJson<Partial<Record<ReceptorId, number>>>(row.receptor_overrides_json),
    beverageStructure: parseJson<BeverageStructure>(row.beverage_structure_json),
    culinaryStructure: parseJson<CulinaryStructure>(row.culinary_structure_json),
    hospitalityMeta: parseJson<HospitalityMeta>(row.hospitality_meta_json),
  };
}

export function mapCompound(row: Record<string, unknown>): Compound {
  let descriptors: string[] = [];
  try {
    descriptors = JSON.parse(String(row.sensory_descriptors ?? "[]"));
  } catch {
    descriptors = [];
  }
  return {
    id: String(row.id),
    name: String(row.name),
    chemicalClass: String(row.chemical_class ?? ""),
    casNumber: String(row.cas_number ?? ""),
    formula: String(row.formula ?? ""),
    pubchemCid: row.pubchem_cid == null ? null : Number(row.pubchem_cid),
    sensoryDescriptors: descriptors,
    source: src(row),
    sensoryTags: parseJson<string[]>(row.sensory_tags_json),
    solubility: parseJson<CompoundSolubility>(row.solubility_json),
    volatility: parseJson<CompoundVolatility>(row.volatility_json),
    odorThreshold: parseJson<CompoundOdorThreshold>(row.odor_threshold_json),
    persistenceCurve: parseCurve(row.persistence_curve_json),
    receptors: parseJson<CompoundReceptorTarget[]>(row.receptors_json),
  };
}

export function mapNote(row: Record<string, unknown>): FlavorNote {
  return {
    id: String(row.id),
    name: String(row.name),
    level: Number(row.level) === 1 ? 1 : 2,
    parentId: row.parent_id == null ? null : String(row.parent_id),
    description: String(row.description ?? ""),
    source: src(row),
  };
}

export function mapTechnique(row: Record<string, unknown>): Technique {
  return {
    id: String(row.id),
    name: String(row.name),
    category: String(row.category ?? ""),
    mechanism: String(row.mechanism ?? ""),
    description: String(row.description ?? ""),
    source: src(row),
    parameters: parseJson<TechniqueParameters>(row.parameters_json),
    relatedCompoundIds: parseJson<string[]>(row.related_compound_ids_json),
  };
}

export function mapFoodCompound(row: Record<string, unknown>): FoodCompound {
  return {
    foodId: String(row.food_id),
    compoundId: String(row.compound_id),
    prominence: String(row.prominence) as FoodCompound["prominence"],
    note: String(row.note ?? ""),
    source: src(row),
  };
}

export function mapCompoundNote(row: Record<string, unknown>): CompoundFlavorNote {
  return {
    compoundId: String(row.compound_id),
    flavorNoteId: String(row.flavor_note_id),
    intensity: String(row.intensity) as CompoundFlavorNote["intensity"],
    source: src(row),
  };
}

export function mapFoodTechnique(row: Record<string, unknown>): FoodTechnique {
  return {
    foodId: String(row.food_id),
    techniqueId: String(row.technique_id),
    effect: String(row.effect ?? ""),
    source: src(row),
  };
}

export function mapPairing(row: Record<string, unknown>): FoodPairing {
  let shared: string[] = [];
  try {
    shared = JSON.parse(String(row.shared_compound_ids ?? "[]"));
  } catch {
    shared = [];
  }
  const tierVal = row.tier == null || row.tier === "" ? undefined : (String(row.tier) as PairingTier);
  const affinityVal = row.affinity_score == null ? undefined : Number(row.affinity_score);
  return {
    foodAId: String(row.food_a_id),
    foodBId: String(row.food_b_id),
    pairingType: String(row.pairing_type) as FoodPairing["pairingType"],
    sharedCompoundIds: shared,
    rationale: String(row.rationale ?? ""),
    source: src(row),
    tier: tierVal,
    affinityScore: Number.isFinite(affinityVal) ? affinityVal : undefined,
  };
}

export function mapAvoidPairing(row: Record<string, unknown>): AvoidPairing {
  return {
    foodAId: String(row.food_a_id),
    foodBId: String(row.food_b_id),
    severity: String(row.severity ?? "high"),
    clashType: String(row.clash_type ?? ""),
    reason: String(row.reason ?? ""),
    mitigation: row.mitigation ? String(row.mitigation) : undefined,
    source: src(row),
  };
}

export function mapFieldDef(row: Record<string, unknown>): CustomFieldDef {
  return {
    id: String(row.id),
    entityType: String(row.entity_type) as CustomFieldDef["entityType"],
    entityId: row.entity_id == null || row.entity_id === "" ? null : String(row.entity_id),
    key: String(row.key),
    label: String(row.label),
    fieldType: String(row.field_type) as CustomFieldType,
    createdAt: String(row.created_at),
  };
}

export function customFieldsFor(entityType: EntityType, entityId: string): CustomFieldValue[] {
  const database = getDb();
  const defs = database
    .prepare(
      `SELECT * FROM custom_field_defs
       WHERE (entity_type = ? OR entity_type = 'all')
         AND (entity_id IS NULL OR entity_id = ? OR entity_id = '')
       ORDER BY label`,
    )
    .all(entityType, entityId)
    .map(mapFieldDef);
  const values = database
    .prepare(
      `SELECT field_id, value_json FROM custom_field_values WHERE entity_type = ? AND entity_id = ?`,
    )
    .all(entityType, entityId);
  const byId = new Map(values.map((v) => [String(v.field_id), String(v.value_json)]));
  return defs
    .map((def) => {
      const raw = byId.get(def.id);
      if (raw == null) return null;
      let value: unknown = raw;
      try {
        value = JSON.parse(raw);
      } catch {
        value = raw;
      }
      return { fieldId: def.id, entityType, entityId, value, def };
    })
    .filter((v): v is CustomFieldValue => v != null);
}

export function counts() {
  const database = getDb();
  const n = (sql: string) => Number((database.prepare(sql).get() as { n: number }).n);
  return {
    foods: n("SELECT COUNT(*) AS n FROM foods"),
    compounds: n("SELECT COUNT(*) AS n FROM compounds"),
    notes: n("SELECT COUNT(*) AS n FROM flavor_notes"),
    techniques: n("SELECT COUNT(*) AS n FROM techniques"),
    foodCompounds: n("SELECT COUNT(*) AS n FROM food_compounds"),
    compoundFlavorNotes: n("SELECT COUNT(*) AS n FROM compound_flavor_notes"),
    foodTechniques: n("SELECT COUNT(*) AS n FROM food_techniques"),
    foodPairings: n("SELECT COUNT(*) AS n FROM food_pairings"),
  };
}
