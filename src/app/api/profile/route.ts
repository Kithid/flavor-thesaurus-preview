import { flavorProfile, getCompound, getFood, listCompounds, listFoods } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") === "compound" ? "compound" : "food";
  const id = url.searchParams.get("id") ?? (kind === "food" ? "strawberry" : "linalool");
  const entity = kind === "food" ? getFood(id) : getCompound(id);
  if (!entity) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({
    kind,
    entity,
    profile: flavorProfile(kind, id),
    foods: listFoods().map((f) => ({ id: f.id, name: f.name })),
    compounds: listCompounds().map((c) => ({ id: c.id, name: c.name, formula: c.formula })),
  });
}
