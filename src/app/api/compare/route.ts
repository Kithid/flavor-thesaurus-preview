import { compareEntities } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") === "compound" ? "compound" : "food";
  const ids = (url.searchParams.get("ids") ?? "").split(",").filter(Boolean);
  if (ids.length < 2) {
    return Response.json({ error: "Choose 2 to 4 entities." }, { status: 400 });
  }
  try {
    return Response.json(compareEntities(kind, ids));
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Compare failed." }, { status: 400 });
  }
}
