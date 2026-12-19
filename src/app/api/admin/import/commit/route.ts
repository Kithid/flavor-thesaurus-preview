import { requireAdmin } from "@/lib/auth";
import { readJsonBody } from "@/lib/http";
import { commitImport } from "@/lib/import";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const previewId = typeof parsed.body.previewId === "string" ? parsed.body.previewId : "";
  if (!previewId) return Response.json({ error: "previewId required" }, { status: 400 });
  try {
    return Response.json({ ok: true, counts: commitImport(previewId) });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Commit failed." }, { status: 400 });
  }
}
