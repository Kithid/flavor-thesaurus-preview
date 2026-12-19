import { requireAdmin } from "@/lib/auth";
import { readJsonBody } from "@/lib/http";
import { listCompounds, listFoods, listNotes, listTechniques } from "@/lib/queries";
import { deleteEntity, upsertCompound, upsertFood, upsertNote, upsertTechnique } from "@/lib/mutations";
import type { EntityType } from "@/lib/types";

export const runtime = "nodejs";

const ENTITY_TYPES: EntityType[] = ["food", "compound", "note", "technique"];

function isEntityType(value: string | null): value is EntityType {
  return !!value && ENTITY_TYPES.includes(value as EntityType);
}

export async function GET(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const type = new URL(req.url).searchParams.get("type");
  if (type && !isEntityType(type)) return Response.json({ error: "Unknown entity type." }, { status: 400 });
  if (type === "compound") return Response.json({ items: listCompounds() });
  if (type === "note") return Response.json({ items: listNotes() });
  if (type === "technique") return Response.json({ items: listTechniques() });
  return Response.json({ items: listFoods() });
}

export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const type = parsed.body.type;
  const entity = parsed.body.entity;
  if (!entity || typeof entity !== "object" || Array.isArray(entity)) {
    return Response.json({ error: "entity object required." }, { status: 400 });
  }
  try {
    if (type === "food") return Response.json(upsertFood(entity as Record<string, unknown>));
    if (type === "compound") return Response.json(upsertCompound(entity as Record<string, unknown>));
    if (type === "note") return Response.json(upsertNote(entity as Record<string, unknown>));
    if (type === "technique") return Response.json(upsertTechnique(entity as Record<string, unknown>));
    return Response.json({ error: "Unknown entity type." }, { status: 400 });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Save failed." }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const url = new URL(req.url);
  const type = url.searchParams.get("type");
  const id = url.searchParams.get("id");
  if (!type || !id) return Response.json({ error: "type and id required" }, { status: 400 });
  if (!isEntityType(type)) return Response.json({ error: "Unknown entity type." }, { status: 400 });
  deleteEntity(type, id);
  return Response.json({ ok: true });
}
