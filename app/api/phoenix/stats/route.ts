import { NextResponse } from "next/server";
import { getPhoenixPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const pool = getPhoenixPool();
  const [volume, oi, markets] = await Promise.all([
    pool.query(`
      SELECT COALESCE(sum(volume_quote), 0) AS volume_24h,
             COALESCE(sum(trade_count), 0) AS trades_24h
      FROM candles
      WHERE timeframe = '1h'
        AND external_source IS NULL
        AND timestamp >= now() - interval '24 hours'
    `),
    pool.query(`
      SELECT COALESCE(sum(oi_usd), 0) AS open_interest_usd,
             max(snapshot_timestamp) AS as_of
      FROM (
        SELECT DISTINCT ON (asset_id)
          open_interest_value / power(10, open_interest_decimals) * mark_price AS oi_usd,
          snapshot_timestamp
        FROM market_info_snapshots
        WHERE snapshot_timestamp > now() - interval '1 hour'
          AND mark_price IS NOT NULL
        ORDER BY asset_id, snapshot_timestamp DESC
      ) latest
    `),
    pool.query(`
      SELECT count(*) AS active_markets
      FROM markets
      WHERE tombstoned_at_slot IS NULL AND is_active
    `),
  ]);

  return NextResponse.json(
    {
      volume24h: Number(volume.rows[0].volume_24h),
      trades24h: Number(volume.rows[0].trades_24h),
      openInterestUsd: Number(oi.rows[0].open_interest_usd),
      openInterestAsOf: oi.rows[0].as_of,
      activeMarkets: Number(markets.rows[0].active_markets),
    },
    { headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate=300" } }
  );
}
