import { CLUSTERS, dominantFamilyForFood, getAsymmetricPresets, listFoods, matrixData } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const preset = url.searchParams.get("preset");
  const modeParam = url.searchParams.get("mode");
  const idsParam = url.searchParams.get("ids");
  const rowsParam = url.searchParams.get("rows");
  const colsParam = url.searchParams.get("cols");

  const asymmetricPresets = getAsymmetricPresets();
  const foodsIndex = listFoods().map((f) => ({
    id: f.id,
    name: f.name,
    category: f.category,
    familyId: dominantFamilyForFood(f.id),
    allergens: f.hospitalityMeta?.allergens ?? [],
  }));

  const isAsymmetric =
    modeParam === "asymmetric" ||
    Boolean(rowsParam || colsParam) ||
    Boolean(preset && asymmetricPresets[preset]);

  if (isAsymmetric) {
    let rowIds = rowsParam ? rowsParam.split(",").filter(Boolean) : [];
    let colIds = colsParam ? colsParam.split(",").filter(Boolean) : [];
    if ((!rowIds.length || !colIds.length) && preset && asymmetricPresets[preset]) {
      rowIds = asymmetricPresets[preset].rowIds;
      colIds = asymmetricPresets[preset].colIds;
    }
    if (!rowIds.length && !colIds.length && rowsParam === null && colsParam === null) {
      const def = asymmetricPresets["dishes-x-wines"];
      rowIds = def.rowIds;
      colIds = def.colIds;
    }
    return Response.json({
      ...matrixData(rowIds, colIds),
      presets: CLUSTERS,
      asymmetricPresets,
      foodsIndex,
    });
  }

  let ids = idsParam ? idsParam.split(",").filter(Boolean) : [];
  if (!ids.length && preset && CLUSTERS[preset]) ids = CLUSTERS[preset].foodIds;
  if (!ids.length && idsParam === null) ids = CLUSTERS.mediterranean.foodIds;
  return Response.json({
    ...matrixData(ids),
    presets: CLUSTERS,
    asymmetricPresets,
    foodsIndex,
  });
}
