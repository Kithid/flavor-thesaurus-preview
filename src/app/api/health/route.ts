import { counts, dbPath, getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  getDb();
  return Response.json({ ok: true, db: dbPath(), counts: counts() });
}
