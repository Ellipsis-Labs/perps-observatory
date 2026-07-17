import { NextRequest, NextResponse } from "next/server";
import { getJupiterPool } from "@/lib/db";
import { FILL_TYPES, USD_SCALE, VOLUME_EXPR } from "@/lib/jupiter";
import { getJupiterDailyVolume } from "@/lib/jupiterCache";
import { parseRange } from "@/lib/ranges";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const range = parseRange(req.nextUrl.searchParams.get("range"));

  let points: { t: string; vol: number; trades: number }[];

  if (range === "24h" || range === "7d") {
    const interval = range === "24h" ? "24 hours" : "7 days";
    const { rows } = await getJupiterPool().query(
      `SELECT date_trunc('hour', block_time) AS bucket,
              sum(${VOLUME_EXPR})::float8 / ${USD_SCALE} AS vol,
              count(*)::int AS trades
       FROM jupiter.actions
       WHERE action_type IN ${FILL_TYPES}
         AND block_time >= now() - interval '${interval}'
       GROUP BY 1 ORDER BY 1`
    );
    points = rows.map((r) => ({
      t: r.bucket.toISOString(),
      vol: Number(r.vol),
      trades: r.trades,
    }));
  } else {
    const daily = await getJupiterDailyVolume();
    points = range === "30d" ? daily.slice(-30) : daily;
  }

  return NextResponse.json(
    { range, points },
    { headers: { "Cache-Control": "s-maxage=120, stale-while-revalidate=600" } }
  );
}
