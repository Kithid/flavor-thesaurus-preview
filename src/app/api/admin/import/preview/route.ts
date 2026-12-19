import { requireAdmin } from "@/lib/auth";
import { readJsonBody } from "@/lib/http";
import { previewImport } from "@/lib/import";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const text = typeof parsed.body.text === "string" ? parsed.body.text : "";
  if (!text) return Response.json({ error: "Paste or upload CSV/JSON first." }, { status: 400 });
  try {
    const format =
      parsed.body.format === "csv" || parsed.body.format === "json"
        ? parsed.body.format
        : text.trim().startsWith("{") || text.trim().startsWith("[")
          ? "json"
          : "csv";
    const kind = typeof parsed.body.kind === "string" ? parsed.body.kind : undefined;
    return Response.json(previewImport(text, format, kind));
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Could not parse import." }, { status: 400 });
  }
}
