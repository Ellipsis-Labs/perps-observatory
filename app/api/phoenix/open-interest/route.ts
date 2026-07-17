import { NextRequest, NextResponse } from "next/server";
import { getPhoenixPool } from "@/lib/db";
import { parseRange, Range } from "@/lib/ranges";

export const dynamic = "force-dynamic";

// Snapshots are written every 5 minutes for every market, so we sample the
// exact bucket timestamps via the (asset_id, snapshot_timestamp) index instead
// of scanning + DISTINCT ON over the whole table.
const RANGE_CONFIG: Record<
  Range,
  { start: string; step: string; align: string }
> = {
  "24h": { start: "24 hours", step: "1 hour", align: "hour" },
  "7d": { start: "7 days", step: "1 hour", align: "hour" },
  "30d": { start: "30 days", step: "4 hours", align: "hour" },
  all: { start: "10 years", step: "1 day", align: "day" },
};

export async function GET(req: NextRequest) {
  const range = parseRange(req.nextUrl.searchParams.get("range"));
  const { start, step, align } = RANGE_CONFIG[range];

  const pool = getPhoenixPool();
  const result = await pool.query(
    `
    SELECT snapshot_timestamp AS bucket,
           sum(open_interest_value / power(10, open_interest_decimals) * mark_price) AS oi_usd
    FROM market_info_snapshots
    WHERE mark_price IS NOT NULL
      AND snapshot_timestamp IN (
        SELECT generate_series(
          greatest(
            date_trunc($1, now() - $2::interval),
            (SELECT date_trunc($1, min(snapshot_timestamp)) FROM market_info_snapshots)
          ),
          now(),
          $3::interval
        )
      )
    GROUP BY 1
    ORDER BY 1
    `,
    [align, start, step]
  );

  return NextResponse.json(
    {
      range,
      points: result.rows.map((r) => ({
        t: r.bucket,
        oi: Number(r.oi_usd),
      })),
    },
    { headers: { "Cache-Control": "s-maxage=120, stale-while-revalidate=600" } }
  );
}
