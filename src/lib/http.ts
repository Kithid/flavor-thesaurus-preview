export async function readJsonBody(req: Request): Promise<
  { ok: true; body: Record<string, unknown> } | { ok: false; response: Response }
> {
  try {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return { ok: false, response: Response.json({ error: "JSON body must be an object." }, { status: 400 }) };
    }
    return { ok: true, body: body as Record<string, unknown> };
  } catch {
    return { ok: false, response: Response.json({ error: "Malformed JSON." }, { status: 400 }) };
  }
}
