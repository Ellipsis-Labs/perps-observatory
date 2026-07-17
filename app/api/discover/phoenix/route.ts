import { NextResponse } from "next/server";
import { getPhoenixPool } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Most-recent-N taker fills; kept index-only via idx_trades_global_recency,
// which INCLUDEs taker_user_id, total_quote_qty_filled and total_taker_fee.
const TRADE_WINDOW = 50_000;

export async function GET() {
  const pool = getPhoenixPool();

  const [takersRes, positionsRes, pnlRes] = await Promise.all([
    pool.query(`
      WITH recent AS (
        SELECT slot, taker_user_id, total_quote_qty_filled, total_taker_fee
        FROM trades
        ORDER BY slot DESC, slot_index DESC, event_index DESC
        LIMIT ${TRADE_WINDOW}
      ),
      agg AS (
        SELECT taker_user_id,
               count(*)::int AS trades,
               sum(total_quote_qty_filled)::float8 / 1e6 AS volume_usd,
               sum(total_taker_fee)::float8 / 1e6 AS fees_usd
        FROM recent
        GROUP BY 1
      ),
      win AS (SELECT min(slot) AS min_slot FROM recent)
      SELECT u.pubkey, a.trades, a.volume_usd, a.fees_usd, w.min_slot
      FROM agg a
      CROSS JOIN win w
      JOIN users u ON u.id = a.taker_user_id
      ORDER BY a.volume_usd DESC
      LIMIT 20
    `),
    pool.query(`
      WITH latest AS (
        SELECT DISTINCT ON (asset_id) asset_id, mark_price
        FROM market_info_snapshots
        WHERE snapshot_timestamp > now() - interval '1 hour'
          AND mark_price IS NOT NULL
        ORDER BY asset_id, snapshot_timestamp DESC
      )
      SELECT u.pubkey, m.symbol,
             CASE WHEN s.base_lot_position > 0 THEN 'long' ELSE 'short' END AS side,
             abs(s.base_lot_position)::float8 / power(10, m.base_decimals) AS base_size,
             abs(s.base_lot_position)::float8 / power(10, m.base_decimals) * l.mark_price AS usd_value
      FROM trader_position_snapshots s
      JOIN markets m ON m.id = s.market_id
      JOIN latest l ON l.asset_id = m.asset_id
      JOIN users u ON u.id = s.user_id
      WHERE s.base_lot_position <> 0
      ORDER BY usd_value DESC
      LIMIT 20
    `),
    pool.query(`
      WITH agg AS (
        SELECT user_id,
               sum(realized_pnl + funding_payment)::float8 / 1e6 AS pnl_usd,
               sum(total_taker_fee)::float8 / 1e6 AS fees_usd
        FROM trader_pnl_daily
        GROUP BY 1
      ),
      picks AS (
        (SELECT * FROM agg ORDER BY pnl_usd DESC LIMIT 10)
        UNION ALL
        (SELECT * FROM agg ORDER BY pnl_usd ASC LIMIT 10)
      ),
      mx AS (SELECT max(datetime) AS as_of FROM trader_pnl_daily)
      SELECT u.pubkey, p.pnl_usd, p.fees_usd, m.as_of
      FROM picks p
      CROSS JOIN mx m
      JOIN users u ON u.id = p.user_id
      ORDER BY p.pnl_usd DESC
    `),
  ]);

  const activeTakers = takersRes.rows.map((r) => ({
    pubkey: r.pubkey,
    trades: r.trades,
    volumeUsd: Number(r.volume_usd),
    feesUsd: Number(r.fees_usd),
  }));

  // Timestamp of the oldest trade in the window, so the UI can say
  // "last 50K fills ≈ since HH:MM".
  let windowStart: string | null = null;
  if (takersRes.rows.length > 0) {
    const minSlot = takersRes.rows[0].min_slot;
    const tsRes = await pool.query(
      `SELECT transaction_timestamp FROM trades WHERE slot = $1 LIMIT 1`,
      [minSlot]
    );
    if (tsRes.rows.length > 0) {
      windowStart = (tsRes.rows[0].transaction_timestamp as Date).toISOString();
    }
  }

  const largestPositions = positionsRes.rows.map((r) => ({
    pubkey: r.pubkey,
    symbol: r.symbol,
    side: r.side as "long" | "short",
    baseSize: Number(r.base_size),
    usdValue: Number(r.usd_value),
  }));

  const pnlRows = pnlRes.rows.map((r) => ({
    pubkey: r.pubkey,
    pnlUsd: Number(r.pnl_usd),
    feesUsd: Number(r.fees_usd),
  }));
  const pnlWinners = pnlRows.slice(0, 10);
  const pnlLosers = pnlRows.slice(-10).reverse();
  const pnlAsOf =
    pnlRes.rows.length > 0
      ? (pnlRes.rows[0].as_of as Date).toISOString()
      : null;

  return NextResponse.json(
    {
      activeTakers,
      tradeWindow: TRADE_WINDOW,
      windowStart,
      largestPositions,
      pnlWinners,
      pnlLosers,
      pnlAsOf,
    },
    { headers: { "Cache-Control": "s-maxage=120, stale-while-revalidate=600" } }
  );
}
