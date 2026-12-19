import { requireAdmin } from "@/lib/auth";
import { readJsonBody } from "@/lib/http";
import { deleteRelationship, listRelationships, upsertRelationship } from "@/lib/mutations";

export const runtime = "nodejs";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  return Response.json(listRelationships());
}

export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const kind = typeof parsed.body.kind === "string" ? parsed.body.kind : "";
  const relationship = parsed.body.relationship;
  if (!kind || !relationship || typeof relationship !== "object" || Array.isArray(relationship)) {
    return Response.json({ error: "kind and relationship are required." }, { status: 400 });
  }
  try {
    return Response.json(upsertRelationship(kind, relationship as Record<string, unknown>));
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Save failed." }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const kind = typeof parsed.body.kind === "string" ? parsed.body.kind : "";
  const relationship = parsed.body.relationship;
  if (!kind || !relationship || typeof relationship !== "object" || Array.isArray(relationship)) {
    return Response.json({ error: "kind and relationship are required." }, { status: 400 });
  }
  try {
    deleteRelationship(kind, relationship as Record<string, unknown>);
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Delete failed." }, { status: 400 });
  }
}
