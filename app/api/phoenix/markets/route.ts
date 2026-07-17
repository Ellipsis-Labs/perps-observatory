import { NextResponse } from "next/server";
import { getPhoenixPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const pool = getPhoenixPool();
  const result = await pool.query(`
    WITH latest AS (
      SELECT DISTINCT ON (asset_id)
        asset_id,
        mark_price,
        open_interest_value / power(10, open_interest_decimals) * mark_price AS oi_usd,
        snapshot_timestamp
      FROM market_info_snapshots
      WHERE snapshot_timestamp > now() - interval '1 hour'
        AND mark_price IS NOT NULL
      ORDER BY asset_id, snapshot_timestamp DESC
    ),
    vol24 AS (
      SELECT market_id,
             sum(volume_quote) AS vol_24h,
             sum(trade_count) AS trades_24h
      FROM candles
      WHERE timeframe = '1h'
        AND external_source IS NULL
        AND timestamp >= now() - interval '24 hours'
      GROUP BY 1
    ),
    prev AS (
      SELECT asset_id, mark_price AS mark_price_24h_ago
      FROM market_info_snapshots
      WHERE snapshot_timestamp = date_trunc('hour', now() - interval '24 hours')
        AND mark_price IS NOT NULL
    )
    SELECT m.symbol,
           mm.logo_uri,
           mm.display_color,
           l.mark_price,
           l.oi_usd,
           COALESCE(v.vol_24h, 0) AS vol_24h,
           COALESCE(v.trades_24h, 0) AS trades_24h,
           CASE
             WHEN p.mark_price_24h_ago > 0
             THEN (l.mark_price - p.mark_price_24h_ago) / p.mark_price_24h_ago * 100
           END AS change_24h
    FROM markets m
    JOIN latest l ON l.asset_id = m.asset_id
    LEFT JOIN markets_metadata mm ON mm.market_id = m.id
    LEFT JOIN vol24 v ON v.market_id = m.id
    LEFT JOIN prev p ON p.asset_id = m.asset_id
    WHERE m.tombstoned_at_slot IS NULL
      AND m.is_active
    ORDER BY vol_24h DESC
  `);

  return NextResponse.json(
    {
      markets: result.rows.map((r) => ({
        symbol: r.symbol,
        logoUri: r.logo_uri,
        color: r.display_color,
        price: Number(r.mark_price),
        oiUsd: Number(r.oi_usd),
        vol24h: Number(r.vol_24h),
        trades24h: Number(r.trades_24h),
        change24h: r.change_24h === null ? null : Number(r.change_24h),
      })),
    },
    { headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate=300" } }
  );
}
