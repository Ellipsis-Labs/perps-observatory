import { NextRequest, NextResponse } from "next/server";
import { getJupiterPool } from "@/lib/db";
import { FILL_TYPES, OI_DELTA_EXPR, USD_SCALE } from "@/lib/jupiter";
import { getJupiterCurrentOi, getJupiterOiSeries } from "@/lib/jupiterCache";
import { parseRange } from "@/lib/ranges";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Jupiter has no OI snapshots, so the curve is reconstructed from the event
// log. 30d/all use the gap-corrected daily series (exact cumulative sum from
// zero — history starts 2025-11-21). 24h/7d use live hourly naive deltas
// walked backwards from the corrected current-OI anchor, so the newest point
// always equals current OI.
export async function GET(req: NextRequest) {
  const range = parseRange(req.nextUrl.searchParams.get("range"));

  let points: { t: string; oi: number }[];
  if (range === "24h" || range === "7d") {
    const interval = range === "24h" ? "24 hours" : "7 days";
    const [{ rows }, current] = await Promise.all([
      getJupiterPool().query(
        `SELECT date_trunc('hour', block_time) AS bucket,
                sum(${OI_DELTA_EXPR})::float8 / ${USD_SCALE} AS net_delta
         FROM jupiter.actions
         WHERE action_type IN ${FILL_TYPES}
           AND block_time >= now() - interval '${interval}'
         GROUP BY 1 ORDER BY 1`
      ),
      getJupiterCurrentOi(),
    ]);
    // oi[i] = OI after all events in bucket i = anchor - sum(deltas after i)
    points = new Array(rows.length);
    let oi = current.totalOiUsd;
    for (let i = rows.length - 1; i >= 0; i--) {
      points[i] = { t: rows[i].bucket.toISOString(), oi: Math.max(0, oi) };
      oi -= Number(rows[i].net_delta);
    }
  } else {
    const series = await getJupiterOiSeries();
    let cum = 0;
    const all = series.days.map((d) => {
      cum += d.netDelta;
      return { t: d.t, oi: Math.max(0, cum) };
    });
    points = range === "30d" ? all.slice(-30) : all;
  }

  return NextResponse.json(
    { range, approximate: true, points },
    { headers: { "Cache-Control": "s-maxage=120, stale-while-revalidate=600" } }
  );
}
