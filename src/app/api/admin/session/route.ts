import { adminConfigured, isAdminRequest } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  return Response.json({
    configured: adminConfigured(),
    authenticated: await isAdminRequest(),
  });
}
