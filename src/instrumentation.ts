export async function register() {
  if (process.env.NEXT_STATIC_EXPORT === "1") return;
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getDb } = await import("./lib/db");
    getDb();
  }
}
