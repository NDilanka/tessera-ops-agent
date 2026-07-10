// Demo-reset endpoint — reseeds the database to the fixed dataset so the public
// demo returns to a known-good state (any refunds/emails/trial extensions the
// copilot made are wiped). Shares lib/seed.ts with `npm run seed`.
//
// Guarded by CRON_SECRET: the caller must send `Authorization: Bearer <secret>`.
// Vercel Cron sends exactly this header when CRON_SECRET is set (see vercel.json
// for the hourly schedule). If CRON_SECRET is unset the route refuses to run so
// it can't be triggered anonymously in production.
import { runSeed } from "@/lib/seed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json(
      { error: "not_configured", message: "CRON_SECRET is not set; reset is disabled." },
      { status: 503 },
    );
  }
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const counts = await runSeed();
    return Response.json({ ok: true, reseeded: counts });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return Response.json({ ok: false, error: "seed_failed", message }, { status: 500 });
  }
}

// Vercel Cron issues GET by default; accept it too so the schedule works
// without extra config, with the same secret check.
export async function GET(req: Request) {
  return POST(req);
}
