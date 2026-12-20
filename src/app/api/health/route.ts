import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  // Git operations don't require Postgres. Only load the pool when configured.
  if (!process.env.DATABASE_URL)
    return Response.json({ ok: true, database: "not configured" });
  try {
    const { db } = await import("@/db");
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, database: "connected" });
  } catch {
    return Response.json(
      { ok: false, database: "unavailable" },
      { status: 503 },
    );
  }
}
