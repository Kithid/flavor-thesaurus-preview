import { CLUSTERS, listFoods, matrixData } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const preset = url.searchParams.get("preset");
  const idsParam = url.searchParams.get("ids");
  let ids = idsParam ? idsParam.split(",").filter(Boolean) : [];
  if (!ids.length && preset && CLUSTERS[preset]) ids = CLUSTERS[preset].foodIds;
  if (!ids.length) ids = CLUSTERS.mediterranean.foodIds;
  return Response.json({
    ...matrixData(ids),
    presets: CLUSTERS,
    foodsIndex: listFoods().map((f) => ({ id: f.id, name: f.name, category: f.category })),
  });
}
