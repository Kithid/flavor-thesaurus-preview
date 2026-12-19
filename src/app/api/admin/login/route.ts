import { adminConfigured, createSessionToken, requestIsHttps, sessionCookie, verifyPasscode } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!adminConfigured()) {
    return Response.json(
      { error: "Admin mode is locked until ADMIN_PASSCODE is configured." },
      { status: 503 },
    );
  }
  const body = (await req.json().catch(() => ({}))) as { passcode?: string };
  if (!body.passcode || !verifyPasscode(body.passcode)) {
    return Response.json({ error: "Incorrect passcode." }, { status: 401 });
  }
  const res = Response.json({ ok: true });
  const cookie = sessionCookie(createSessionToken(), requestIsHttps(req));
  res.headers.append(
    "Set-Cookie",
    `${cookie.name}=${cookie.value}; Path=${cookie.path}; HttpOnly; SameSite=Lax; Max-Age=${cookie.maxAge}${cookie.secure ? "; Secure" : ""}`,
  );
  return res;
}
