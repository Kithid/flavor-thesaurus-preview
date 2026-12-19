import "server-only";
import crypto from "node:crypto";
import { getDb } from "./db";
import {
  upsertCompound,
  upsertFood,
  upsertNote,
  upsertRelationship,
  upsertTechnique,
} from "./mutations";

export type ImportIssue = { row: number; level: "error" | "warning"; message: string };

export type ImportPreview = {
  id: string;
  kind: string;
  rows: Record<string, unknown>[];
  errors: ImportIssue[];
  warnings: ImportIssue[];
  counts: { parsed: number; valid: number; neu: number; updated: number };
};

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cell = "";
  let row: string[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const filtered = rows.filter((r) => r.some((c) => c.trim()));
  if (filtered.length === 0) return [];
  const headers = filtered[0].map((h) => h.trim());
  return filtered.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = (r[i] ?? "").trim();
    });
    return obj;
  });
}

function detectKind(payload: unknown, hint?: string): string {
  if (hint) return hint;
  if (Array.isArray(payload) && payload[0] && typeof payload[0] === "object") {
    const row = payload[0] as Record<string, unknown>;
    if (row.foodId && row.compoundId) return "foodCompound";
    if (row.compoundId && row.flavorNoteId) return "compoundFlavorNote";
    if (row.foodId && row.techniqueId) return "foodTechnique";
    if (row.foodAId && row.foodBId) return "foodPairing";
    if (row.casNumber || row.formula || row.pubchemCid) return "compounds";
    if (row.mechanism) return "techniques";
    if (row.level || row.parentId) return "notes";
    if (row.flavorProfile || row.category) return "foods";
  }
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (obj.foods || obj.compounds || obj.relationships) return "bundle";
  }
  return "foods";
}

function exists(kind: string, row: Record<string, unknown>): boolean {
  const db = getDb();
  if (kind === "foods") return !!db.prepare("SELECT id FROM foods WHERE id = ?").get(String(row.id ?? ""));
  if (kind === "compounds") return !!db.prepare("SELECT id FROM compounds WHERE id = ?").get(String(row.id ?? ""));
  if (kind === "notes") return !!db.prepare("SELECT id FROM flavor_notes WHERE id = ?").get(String(row.id ?? ""));
  if (kind === "techniques") return !!db.prepare("SELECT id FROM techniques WHERE id = ?").get(String(row.id ?? ""));
  if (kind === "foodCompound") {
    return !!db
      .prepare("SELECT food_id FROM food_compounds WHERE food_id = ? AND compound_id = ?")
      .get(String(row.foodId ?? row.food_id ?? ""), String(row.compoundId ?? row.compound_id ?? ""));
  }
  if (kind === "compoundFlavorNote") {
    return !!db
      .prepare("SELECT compound_id FROM compound_flavor_notes WHERE compound_id = ? AND flavor_note_id = ?")
      .get(String(row.compoundId ?? row.compound_id ?? ""), String(row.flavorNoteId ?? row.flavor_note_id ?? ""));
  }
  if (kind === "foodTechnique") {
    return !!db
      .prepare("SELECT food_id FROM food_techniques WHERE food_id = ? AND technique_id = ?")
      .get(String(row.foodId ?? row.food_id ?? ""), String(row.techniqueId ?? row.technique_id ?? ""));
  }
  if (kind === "foodPairing") {
    const a = String(row.foodAId ?? row.food_a_id ?? "");
    const b = String(row.foodBId ?? row.food_b_id ?? "");
    const [x, y] = a < b ? [a, b] : [b, a];
    return !!db.prepare("SELECT food_a_id FROM food_pairings WHERE food_a_id = ? AND food_b_id = ?").get(x, y);
  }
  return false;
}

type StagedIds = {
  foods: Set<string>;
  compounds: Set<string>;
  notes: Set<string>;
  techniques: Set<string>;
};

function collectStaged(batches: { kind: string; rows: Record<string, unknown>[] }[]): StagedIds {
  const staged: StagedIds = {
    foods: new Set(),
    compounds: new Set(),
    notes: new Set(),
    techniques: new Set(),
  };
  for (const batch of batches) {
    for (const row of batch.rows) {
      const id = String(row.id ?? "").trim();
      if (!id) continue;
      if (batch.kind === "foods") staged.foods.add(id);
      if (batch.kind === "compounds") staged.compounds.add(id);
      if (batch.kind === "notes") staged.notes.add(id);
      if (batch.kind === "techniques") staged.techniques.add(id);
    }
  }
  return staged;
}

function knownId(
  table: "foods" | "compounds" | "flavor_notes" | "techniques",
  staged: Set<string>,
  id: string,
): boolean {
  return staged.has(id) || !!getDb().prepare(`SELECT id FROM ${table} WHERE id = ?`).get(id);
}

function validateRow(
  kind: string,
  row: Record<string, unknown>,
  index: number,
  issues: ImportIssue[],
  staged: StagedIds,
) {
  const n = index + 1;
  const need = (key: string, alt?: string) => {
    const v = row[key] ?? (alt ? row[alt] : undefined);
    if (v == null || String(v).trim() === "") {
      issues.push({ row: n, level: "error", message: `Missing ${key}.` });
      return false;
    }
    return true;
  };
  const requireRef = (
    table: "foods" | "compounds" | "flavor_notes" | "techniques",
    stagedSet: Set<string>,
    id: string,
    label: string,
  ) => {
    if (!id) return;
    if (!knownId(table, stagedSet, id)) {
      issues.push({ row: n, level: "error", message: `${label} ${id} does not exist in the catalog or this import.` });
    }
  };
  if (kind === "foods" || kind === "compounds" || kind === "notes" || kind === "techniques") {
    need("id");
    need("name");
    if (row.id && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(row.id))) {
      issues.push({ row: n, level: "error", message: "id must be a lowercase slug." });
    }
  }
  if (kind === "compounds" && row.pubchemCid && Number.isNaN(Number(row.pubchemCid))) {
    issues.push({ row: n, level: "error", message: "pubchemCid must be a number." });
  }
  if (kind === "notes") {
    const parentId = String(row.parentId ?? row.parent_id ?? "").trim();
    if (parentId) requireRef("flavor_notes", staged.notes, parentId, "Parent flavor note");
  }
  if (kind === "foodCompound") {
    need("foodId", "food_id");
    need("compoundId", "compound_id");
    requireRef("foods", staged.foods, String(row.foodId ?? row.food_id ?? ""), "Food");
    requireRef("compounds", staged.compounds, String(row.compoundId ?? row.compound_id ?? ""), "Compound");
  }
  if (kind === "compoundFlavorNote") {
    need("compoundId", "compound_id");
    need("flavorNoteId", "flavor_note_id");
    requireRef("compounds", staged.compounds, String(row.compoundId ?? row.compound_id ?? ""), "Compound");
    requireRef("flavor_notes", staged.notes, String(row.flavorNoteId ?? row.flavor_note_id ?? ""), "Flavor note");
  }
  if (kind === "foodTechnique") {
    need("foodId", "food_id");
    need("techniqueId", "technique_id");
    requireRef("foods", staged.foods, String(row.foodId ?? row.food_id ?? ""), "Food");
    requireRef("techniques", staged.techniques, String(row.techniqueId ?? row.technique_id ?? ""), "Technique");
  }
  if (kind === "foodPairing") {
    need("foodAId", "food_a_id");
    need("foodBId", "food_b_id");
    requireRef("foods", staged.foods, String(row.foodAId ?? row.food_a_id ?? ""), "Food");
    requireRef("foods", staged.foods, String(row.foodBId ?? row.food_b_id ?? ""), "Food");
    const shared = Array.isArray(row.sharedCompoundIds)
      ? row.sharedCompoundIds.map(String)
      : String(row.sharedCompoundIds ?? row.shared_compound_ids ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
    for (const compoundId of shared) {
      requireRef("compounds", staged.compounds, compoundId, "Compound");
    }
  }
  if (!row.source && !row.source_name) {
    issues.push({ row: n, level: "warning", message: "No source citation provided." });
  }
}

function flattenBundle(payload: Record<string, unknown>): { kind: string; rows: Record<string, unknown>[] }[] {
  const out: { kind: string; rows: Record<string, unknown>[] }[] = [];
  if (Array.isArray(payload.foods)) out.push({ kind: "foods", rows: payload.foods as Record<string, unknown>[] });
  if (Array.isArray(payload.compounds)) out.push({ kind: "compounds", rows: payload.compounds as Record<string, unknown>[] });
  if (Array.isArray(payload.flavorNotes)) out.push({ kind: "notes", rows: payload.flavorNotes as Record<string, unknown>[] });
  if (Array.isArray(payload.techniques)) out.push({ kind: "techniques", rows: payload.techniques as Record<string, unknown>[] });
  const rel = (payload.relationships ?? {}) as Record<string, unknown>;
  if (Array.isArray(rel.foodCompounds)) out.push({ kind: "foodCompound", rows: rel.foodCompounds as Record<string, unknown>[] });
  if (Array.isArray(rel.compoundFlavorNotes)) {
    out.push({ kind: "compoundFlavorNote", rows: rel.compoundFlavorNotes as Record<string, unknown>[] });
  }
  if (Array.isArray(rel.foodTechniques)) out.push({ kind: "foodTechnique", rows: rel.foodTechniques as Record<string, unknown>[] });
  if (Array.isArray(rel.foodPairings)) out.push({ kind: "foodPairing", rows: rel.foodPairings as Record<string, unknown>[] });
  return out;
}

export function previewImport(raw: string, format: "json" | "csv", kindHint?: string): ImportPreview {
  let parsed: unknown;
  if (format === "csv") parsed = parseCsv(raw);
  else parsed = JSON.parse(raw);

  const errors: ImportIssue[] = [];
  const warnings: ImportIssue[] = [];
  const displayRows: Record<string, unknown>[] = [];
  let neu = 0;
  let updated = 0;
  let valid = 0;

  const batches =
    !Array.isArray(parsed) && parsed && typeof parsed === "object" && detectKind(parsed, kindHint) === "bundle"
      ? flattenBundle(parsed as Record<string, unknown>)
      : [
          {
            kind: detectKind(parsed, kindHint),
            rows: (Array.isArray(parsed) ? parsed : [parsed]) as Record<string, unknown>[],
          },
        ];

  const staged = collectStaged(batches);
  let rowIndex = 0;
  for (const batch of batches) {
    for (const row of batch.rows) {
      const issues: ImportIssue[] = [];
      validateRow(batch.kind, row, rowIndex, issues, staged);
      for (const issue of issues) {
        if (issue.level === "error") errors.push(issue);
        else warnings.push(issue);
      }
      const ok = !issues.some((i) => i.level === "error");
      if (ok) {
        valid += 1;
        if (exists(batch.kind, row)) updated += 1;
        else neu += 1;
      }
      displayRows.push({ _kind: batch.kind, _ok: ok, ...row });
      rowIndex += 1;
    }
  }

  const id = crypto.randomUUID();
  const preview: ImportPreview = {
    id,
    kind: batches.map((b) => b.kind).join(","),
    rows: displayRows.slice(0, 200),
    errors,
    warnings,
    counts: { parsed: displayRows.length, valid, neu, updated },
  };
  getDb()
    .prepare("INSERT INTO import_previews(id, payload_json, created_at) VALUES (?, ?, ?)")
    .run(id, JSON.stringify({ batches, preview }), new Date().toISOString());
  return preview;
}

function orderNotes(rows: Record<string, unknown>[]) {
  const ids = new Set(rows.map((row) => String(row.id ?? "")));
  const pending = [...rows];
  const ordered: Record<string, unknown>[] = [];
  const done = new Set<string>();
  while (pending.length) {
    const index = pending.findIndex((row) => {
      const parentId = String(row.parentId ?? row.parent_id ?? "").trim();
      return !parentId || done.has(parentId) || !ids.has(parentId);
    });
    if (index < 0) {
      ordered.push(...pending);
      break;
    }
    const [row] = pending.splice(index, 1);
    ordered.push(row);
    done.add(String(row.id ?? ""));
  }
  return ordered;
}

export function commitImport(previewId: string) {
  const row = getDb().prepare("SELECT payload_json FROM import_previews WHERE id = ?").get(previewId);
  if (!row) throw new Error("Preview expired or not found. Run validation again.");
  const payload = JSON.parse(String(row.payload_json)) as {
    batches: { kind: string; rows: Record<string, unknown>[] }[];
    preview: ImportPreview;
  };
  if (payload.preview.errors.length) {
    throw new Error("Cannot commit an import that still has errors.");
  }
  const db = getDb();
  db.exec("BEGIN");
  try {
    const entityOrder = ["foods", "compounds", "techniques", "notes"];
    const ordered = [...payload.batches].sort((a, b) => {
      const ai = entityOrder.indexOf(a.kind);
      const bi = entityOrder.indexOf(b.kind);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });
    for (const batch of ordered) {
      const rows = batch.kind === "notes" ? orderNotes(batch.rows) : batch.rows;
      for (const item of rows) {
        if (batch.kind === "foods") upsertFood(item);
        else if (batch.kind === "compounds") upsertCompound(item);
        else if (batch.kind === "notes") upsertNote(item);
        else if (batch.kind === "techniques") upsertTechnique(item);
        else upsertRelationship(batch.kind, item);
      }
    }
    db.prepare("DELETE FROM import_previews WHERE id = ?").run(previewId);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return payload.preview.counts;
}
