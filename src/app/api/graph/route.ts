import { CLUSTERS, graphData } from "@/lib/queries";
import type { EntityType } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const types = url.searchParams.get("types")?.split(",").filter(Boolean) as EntityType[] | undefined;
  const data = graphData({
    types,
    focusType: (url.searchParams.get("focusType") as EntityType | null) ?? undefined,
    focusId: url.searchParams.get("focusId") ?? undefined,
    hops: Number(url.searchParams.get("hops") ?? "1"),
    cluster: url.searchParams.get("cluster") ?? undefined,
  });
  return Response.json({ ...data, clusters: CLUSTERS });
}
