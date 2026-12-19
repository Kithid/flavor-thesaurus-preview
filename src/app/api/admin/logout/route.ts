import { clearSessionCookie, requestIsHttps } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const res = Response.json({ ok: true });
  const cookie = clearSessionCookie(requestIsHttps(req));
  res.headers.append(
    "Set-Cookie",
    `${cookie.name}=; Path=${cookie.path}; HttpOnly; SameSite=Lax; Max-Age=0${cookie.secure ? "; Secure" : ""}`,
  );
  return res;
}
