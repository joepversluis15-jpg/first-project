import { syncGarmin } from "@/lib/garmin";

export const maxDuration = 300;

// Called daily by Vercel Cron (Authorization: Bearer CRON_SECRET).
// Optional ?days=N (max 400) for a one-time backfill.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Niet toegestaan" }, { status: 401 });
  }
  const daysParam = Number(new URL(request.url).searchParams.get("days") ?? 7);
  const days = Number.isFinite(daysParam) ? Math.min(Math.max(Math.round(daysParam), 1), 400) : 7;
  const result = await syncGarmin(days);
  return Response.json(result, { status: result.ok ? 200 : 500 });
}
