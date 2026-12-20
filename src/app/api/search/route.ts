import { searchCatalog } from "@/lib/queries";
import type { EntityType } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const types = url.searchParams.get("types")?.split(",").filter(Boolean) as EntityType[] | undefined;
  const excludeAllergens = url.searchParams.get("excludeAllergens")?.split(",").filter(Boolean);
  const hits = searchCatalog({
    q: url.searchParams.get("q") ?? "",
    types,
    category: url.searchParams.get("category") ?? undefined,
    family: url.searchParams.get("family") ?? undefined,
    relatedType: (url.searchParams.get("relatedType") as EntityType | null) ?? undefined,
    relatedId: url.searchParams.get("relatedId") ?? undefined,
    techniqueCategory: url.searchParams.get("techniqueCategory") ?? undefined,
    excludeAllergens: excludeAllergens?.length ? excludeAllergens : undefined,
    dietary: url.searchParams.get("dietary") ?? undefined,
    barRole: url.searchParams.get("barRole") ?? undefined,
  });
  return Response.json({ hits: hits.slice(0, 200), total: hits.length });
}
