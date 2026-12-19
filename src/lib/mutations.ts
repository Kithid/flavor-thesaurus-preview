import "server-only";
import crypto from "node:crypto";
import { getDb, mapFieldDef, orderedPair, rowExists } from "./db";
import type { CustomFieldType, EntityType } from "./types";

const FIELD_TYPES: CustomFieldType[] = ["text", "tags", "number", "rating", "link", "note"];
const ENTITY_TYPES: Array<EntityType | "all"> = ["food", "compound", "note", "technique", "all"];

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function slugOk(id: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
}

export function upsertFood(input: Record<string, unknown>) {
  const id = str(input.id).trim();
  const name = str(input.name).trim();
  if (!slugOk(id) || !name) throw new Error("Food requires a slug id and name.");
  getDb()
    .prepare(
      `INSERT INTO foods(id, name, category, subcategory, flavor_profile, description, source_name, source_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name=excluded.name, category=excluded.category, subcategory=excluded.subcategory,
         flavor_profile=excluded.flavor_profile, description=excluded.description,
         source_name=excluded.source_name, source_url=excluded.source_url`,
    )
    .run(
      id,
      name,
      str(input.category),
      str(input.subcategory),
      str(input.flavorProfile ?? input.flavor_profile),
      str(input.description),
      str((input.source as { name?: string } | undefined)?.name ?? input.source_name),
      str((input.source as { url?: string } | undefined)?.url ?? input.source_url),
    );
  return { id };
}

export function upsertCompound(input: Record<string, unknown>) {
  const id = str(input.id).trim();
  const name = str(input.name).trim();
  if (!slugOk(id) || !name) throw new Error("Compound requires a slug id and name.");
  const descriptors = Array.isArray(input.sensoryDescriptors)
    ? input.sensoryDescriptors.map(String)
    : str(input.sensoryDescriptors)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
  const cidRaw = input.pubchemCid ?? input.pubchem_cid;
  const cid = cidRaw === "" || cidRaw == null ? null : Number(cidRaw);
  getDb()
    .prepare(
      `INSERT INTO compounds(id, name, chemical_class, cas_number, formula, pubchem_cid, sensory_descriptors, source_name, source_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name=excluded.name, chemical_class=excluded.chemical_class, cas_number=excluded.cas_number,
         formula=excluded.formula, pubchem_cid=excluded.pubchem_cid, sensory_descriptors=excluded.sensory_descriptors,
         source_name=excluded.source_name, source_url=excluded.source_url`,
    )
    .run(
      id,
      name,
      str(input.chemicalClass ?? input.chemical_class),
      str(input.casNumber ?? input.cas_number),
      str(input.formula),
      Number.isFinite(cid) ? cid : null,
      JSON.stringify(descriptors),
      str((input.source as { name?: string } | undefined)?.name ?? input.source_name),
      str((input.source as { url?: string } | undefined)?.url ?? input.source_url),
    );
  return { id };
}

export function upsertNote(input: Record<string, unknown>) {
  const id = str(input.id).trim();
  const name = str(input.name).trim();
  const level = Number(input.level) === 1 ? 1 : 2;
  if (!slugOk(id) || !name) throw new Error("Flavor note requires a slug id and name.");
  const parentId = level === 1 ? null : str(input.parentId ?? input.parent_id) || null;
  if (parentId && !rowExists("flavor_notes", parentId)) {
    throw new Error(`Flavor note parent ${parentId} does not exist.`);
  }
  if (parentId === id) throw new Error("A flavor note cannot be its own parent.");
  getDb()
    .prepare(
      `INSERT INTO flavor_notes(id, name, level, parent_id, description, source_name, source_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name=excluded.name, level=excluded.level, parent_id=excluded.parent_id,
         description=excluded.description, source_name=excluded.source_name, source_url=excluded.source_url`,
    )
    .run(
      id,
      name,
      level,
      parentId,
      str(input.description),
      str((input.source as { name?: string } | undefined)?.name ?? input.source_name),
      str((input.source as { url?: string } | undefined)?.url ?? input.source_url),
    );
  return { id };
}

export function upsertTechnique(input: Record<string, unknown>) {
  const id = str(input.id).trim();
  const name = str(input.name).trim();
  if (!slugOk(id) || !name) throw new Error("Technique requires a slug id and name.");
  getDb()
    .prepare(
      `INSERT INTO techniques(id, name, category, mechanism, description, source_name, source_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name=excluded.name, category=excluded.category, mechanism=excluded.mechanism,
         description=excluded.description, source_name=excluded.source_name, source_url=excluded.source_url`,
    )
    .run(
      id,
      name,
      str(input.category),
      str(input.mechanism),
      str(input.description),
      str((input.source as { name?: string } | undefined)?.name ?? input.source_name),
      str((input.source as { url?: string } | undefined)?.url ?? input.source_url),
    );
  return { id };
}

export function deleteEntity(type: EntityType, id: string) {
  if (type !== "food" && type !== "compound" && type !== "note" && type !== "technique") {
    throw new Error("Unknown entity type.");
  }
  const db = getDb();
  db.exec("BEGIN");
  try {
    if (type === "food") {
      db.prepare("DELETE FROM food_compounds WHERE food_id = ?").run(id);
      db.prepare("DELETE FROM food_techniques WHERE food_id = ?").run(id);
      db.prepare("DELETE FROM food_pairings WHERE food_a_id = ? OR food_b_id = ?").run(id, id);
      db.prepare("DELETE FROM foods WHERE id = ?").run(id);
    } else if (type === "compound") {
      db.prepare("DELETE FROM food_compounds WHERE compound_id = ?").run(id);
      db.prepare("DELETE FROM compound_flavor_notes WHERE compound_id = ?").run(id);
      db.prepare("DELETE FROM compounds WHERE id = ?").run(id);
    } else if (type === "note") {
      db.prepare("DELETE FROM compound_flavor_notes WHERE flavor_note_id = ?").run(id);
      db.prepare("UPDATE flavor_notes SET parent_id = NULL WHERE parent_id = ?").run(id);
      db.prepare("DELETE FROM flavor_notes WHERE id = ?").run(id);
    } else {
      db.prepare("DELETE FROM food_techniques WHERE technique_id = ?").run(id);
      db.prepare("DELETE FROM techniques WHERE id = ?").run(id);
    }
    db.prepare("DELETE FROM custom_field_values WHERE entity_type = ? AND entity_id = ?").run(type, id);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function upsertRelationship(kind: string, input: Record<string, unknown>) {
  const db = getDb();
  const sourceName = str((input.source as { name?: string } | undefined)?.name ?? input.source_name);
  const sourceUrl = str((input.source as { url?: string } | undefined)?.url ?? input.source_url);
  if (kind === "foodCompound") {
    const foodId = str(input.foodId ?? input.food_id);
    const compoundId = str(input.compoundId ?? input.compound_id);
    const prominence = str(input.prominence, "secondary");
    if (!foodId || !compoundId) throw new Error("foodCompound requires foodId and compoundId.");
    if (!rowExists("foods", foodId)) throw new Error(`Food ${foodId} does not exist.`);
    if (!rowExists("compounds", compoundId)) throw new Error(`Compound ${compoundId} does not exist.`);
    db.prepare(
      `INSERT INTO food_compounds(food_id, compound_id, prominence, note, source_name, source_url)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(food_id, compound_id) DO UPDATE SET
         prominence=excluded.prominence, note=excluded.note,
         source_name=excluded.source_name, source_url=excluded.source_url`,
    ).run(foodId, compoundId, prominence, str(input.note), sourceName, sourceUrl);
    return { foodId, compoundId };
  }
  if (kind === "compoundFlavorNote") {
    const compoundId = str(input.compoundId ?? input.compound_id);
    const flavorNoteId = str(input.flavorNoteId ?? input.flavor_note_id);
    if (!compoundId || !flavorNoteId) throw new Error("compoundFlavorNote requires compoundId and flavorNoteId.");
    if (!rowExists("compounds", compoundId)) throw new Error(`Compound ${compoundId} does not exist.`);
    if (!rowExists("flavor_notes", flavorNoteId)) throw new Error(`Flavor note ${flavorNoteId} does not exist.`);
    db.prepare(
      `INSERT INTO compound_flavor_notes(compound_id, flavor_note_id, intensity, source_name, source_url)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(compound_id, flavor_note_id) DO UPDATE SET
         intensity=excluded.intensity, source_name=excluded.source_name, source_url=excluded.source_url`,
    ).run(compoundId, flavorNoteId, str(input.intensity, "secondary"), sourceName, sourceUrl);
    return { compoundId, flavorNoteId };
  }
  if (kind === "foodTechnique") {
    const foodId = str(input.foodId ?? input.food_id);
    const techniqueId = str(input.techniqueId ?? input.technique_id);
    if (!foodId || !techniqueId) throw new Error("foodTechnique requires foodId and techniqueId.");
    if (!rowExists("foods", foodId)) throw new Error(`Food ${foodId} does not exist.`);
    if (!rowExists("techniques", techniqueId)) throw new Error(`Technique ${techniqueId} does not exist.`);
    db.prepare(
      `INSERT INTO food_techniques(food_id, technique_id, effect, source_name, source_url)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(food_id, technique_id) DO UPDATE SET
         effect=excluded.effect, source_name=excluded.source_name, source_url=excluded.source_url`,
    ).run(foodId, techniqueId, str(input.effect), sourceName, sourceUrl);
    return { foodId, techniqueId };
  }
  if (kind === "foodPairing") {
    const a0 = str(input.foodAId ?? input.food_a_id);
    const b0 = str(input.foodBId ?? input.food_b_id);
    if (!a0 || !b0 || a0 === b0) throw new Error("foodPairing requires two distinct food ids.");
    if (!rowExists("foods", a0)) throw new Error(`Food ${a0} does not exist.`);
    if (!rowExists("foods", b0)) throw new Error(`Food ${b0} does not exist.`);
    const [a, b] = orderedPair(a0, b0);
    const shared = Array.isArray(input.sharedCompoundIds)
      ? input.sharedCompoundIds.map(String)
      : str(input.sharedCompoundIds)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
    for (const compoundId of shared) {
      if (!rowExists("compounds", compoundId)) throw new Error(`Compound ${compoundId} does not exist.`);
    }
    db.prepare(
      `INSERT INTO food_pairings(food_a_id, food_b_id, pairing_type, shared_compound_ids, rationale, source_name, source_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(food_a_id, food_b_id) DO UPDATE SET
         pairing_type=excluded.pairing_type, shared_compound_ids=excluded.shared_compound_ids,
         rationale=excluded.rationale, source_name=excluded.source_name, source_url=excluded.source_url`,
    ).run(a, b, str(input.pairingType ?? input.pairing_type, "harmonic"), JSON.stringify(shared), str(input.rationale), sourceName, sourceUrl);
    return { foodAId: a, foodBId: b };
  }
  throw new Error("Unknown relationship kind.");
}

export function deleteRelationship(kind: string, input: Record<string, unknown>) {
  const db = getDb();
  if (kind === "foodCompound") {
    db.prepare("DELETE FROM food_compounds WHERE food_id = ? AND compound_id = ?").run(
      str(input.foodId),
      str(input.compoundId),
    );
    return;
  }
  if (kind === "compoundFlavorNote") {
    db.prepare("DELETE FROM compound_flavor_notes WHERE compound_id = ? AND flavor_note_id = ?").run(
      str(input.compoundId),
      str(input.flavorNoteId),
    );
    return;
  }
  if (kind === "foodTechnique") {
    db.prepare("DELETE FROM food_techniques WHERE food_id = ? AND technique_id = ?").run(
      str(input.foodId),
      str(input.techniqueId),
    );
    return;
  }
  if (kind === "foodPairing") {
    const [a, b] = orderedPair(str(input.foodAId), str(input.foodBId));
    db.prepare("DELETE FROM food_pairings WHERE food_a_id = ? AND food_b_id = ?").run(a, b);
    return;
  }
  throw new Error("Unknown relationship kind.");
}

export function listFieldDefs() {
  return getDb().prepare("SELECT * FROM custom_field_defs ORDER BY created_at DESC").all().map(mapFieldDef);
}

export function createFieldDef(input: Record<string, unknown>) {
  const entityType = str(input.entityType) as EntityType | "all";
  const fieldType = str(input.fieldType) as CustomFieldType;
  const key = str(input.key).trim();
  const label = str(input.label).trim();
  if (!ENTITY_TYPES.includes(entityType)) throw new Error("Invalid entity type.");
  if (!FIELD_TYPES.includes(fieldType)) throw new Error("Invalid field type.");
  if (!key || !label) throw new Error("Custom field requires key and label.");
  const id = crypto.randomUUID();
  const entityId = str(input.entityId).trim() || null;
  getDb()
    .prepare(
      `INSERT INTO custom_field_defs(id, entity_type, entity_id, key, label, field_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, entityType, entityId, key, label, fieldType, new Date().toISOString());
  return { id };
}

export function deleteFieldDef(id: string) {
  const db = getDb();
  db.prepare("DELETE FROM custom_field_values WHERE field_id = ?").run(id);
  db.prepare("DELETE FROM custom_field_defs WHERE id = ?").run(id);
}

export function setFieldValue(input: Record<string, unknown>) {
  const fieldId = str(input.fieldId);
  const entityType = str(input.entityType) as EntityType;
  const entityId = str(input.entityId);
  if (!fieldId || !entityType || !entityId) throw new Error("Value requires fieldId, entityType, and entityId.");
  getDb()
    .prepare(
      `INSERT INTO custom_field_values(field_id, entity_type, entity_id, value_json)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(field_id, entity_type, entity_id) DO UPDATE SET value_json=excluded.value_json`,
    )
    .run(fieldId, entityType, entityId, JSON.stringify(input.value ?? null));
}

export function listRelationships() {
  const db = getDb();
  return {
    foodCompounds: db.prepare("SELECT * FROM food_compounds ORDER BY food_id, compound_id").all(),
    compoundFlavorNotes: db.prepare("SELECT * FROM compound_flavor_notes ORDER BY compound_id").all(),
    foodTechniques: db.prepare("SELECT * FROM food_techniques ORDER BY food_id").all(),
    foodPairings: db.prepare("SELECT * FROM food_pairings ORDER BY food_a_id").all(),
  };
}
