import { NextRequest, NextResponse } from "next/server";
import { getPhoenixPool } from "@/lib/db";
import { parseRange } from "@/lib/ranges";

export const dynamic = "force-dynamic";

const HOURLY_SQL = `
  SELECT timestamp AS bucket,
         sum(volume_quote) AS vol,
         sum(trade_count) AS trades
  FROM candles
  WHERE timeframe = '1h'
    AND external_source IS NULL
    AND timestamp >= now() - $1::interval
  GROUP BY 1
  ORDER BY 1
`;

// Daily buckets: finalized 1d candles for past days, plus today's partial day
// aggregated from 1h candles (today's 1d candle may not exist yet, and if it
// does exist mid-day we exclude it to avoid double counting).
const DAILY_SQL = `
  SELECT bucket, sum(vol) AS vol, sum(trades) AS trades FROM (
    SELECT timestamp AS bucket, volume_quote AS vol, trade_count AS trades
    FROM candles
    WHERE timeframe = '1d'
      AND external_source IS NULL
      AND timestamp >= date_trunc('day', now() - $1::interval)
      AND timestamp < date_trunc('day', now())
    UNION ALL
    SELECT date_trunc('day', timestamp), volume_quote, trade_count
    FROM candles
    WHERE timeframe = '1h'
      AND external_source IS NULL
      AND timestamp >= date_trunc('day', now())
  ) t
  GROUP BY 1
  ORDER BY 1
`;

export async function GET(req: NextRequest) {
  const range = parseRange(req.nextUrl.searchParams.get("range"));
  const pool = getPhoenixPool();

  let sql: string;
  let interval: string;
  switch (range) {
    case "24h":
      sql = HOURLY_SQL;
      interval = "24 hours";
      break;
    case "7d":
      sql = HOURLY_SQL;
      interval = "7 days";
      break;
    case "30d":
      sql = DAILY_SQL;
      interval = "30 days";
      break;
    case "all":
      sql = DAILY_SQL;
      interval = "10 years";
      break;
  }

  const result = await pool.query(sql, [interval]);

  return NextResponse.json(
    {
      range,
      points: result.rows.map((r) => ({
        t: r.bucket,
        vol: Number(r.vol),
        trades: Number(r.trades),
      })),
    },
    { headers: { "Cache-Control": "s-maxage=120, stale-while-revalidate=600" } }
  );
}
