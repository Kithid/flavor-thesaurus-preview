import { requireAdmin } from "@/lib/auth";
import { customFieldsFor } from "@/lib/db";
import { readJsonBody } from "@/lib/http";
import { createFieldDef, deleteFieldDef, listFieldDefs, setFieldValue } from "@/lib/mutations";
import type { EntityType } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const url = new URL(req.url);
  const entityType = url.searchParams.get("entityType") as EntityType | null;
  const entityId = url.searchParams.get("entityId");
  if (entityType && entityId) {
    return Response.json({ defs: listFieldDefs(), values: customFieldsFor(entityType, entityId) });
  }
  return Response.json({ defs: listFieldDefs() });
}

export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  try {
    if (parsed.body.action === "value") {
      setFieldValue(parsed.body);
      return Response.json({ ok: true });
    }
    return Response.json(createFieldDef(parsed.body));
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Save failed." }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return Response.json({ error: "id required" }, { status: 400 });
  deleteFieldDef(id);
  return Response.json({ ok: true });
}
