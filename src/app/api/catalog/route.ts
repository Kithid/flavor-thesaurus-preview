import { catalogIndex, familyBrowse } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET() {
  return Response.json({ ...catalogIndex(), families: familyBrowse() });
}
