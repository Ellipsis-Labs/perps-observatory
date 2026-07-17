import { NextRequest, NextResponse } from "next/server";
import { getJupiterPool } from "@/lib/db";
import { FILL_TYPES, USD_SCALE, VOLUME_EXPR } from "@/lib/jupiter";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Signed realized PnL on position-reducing fills.
const PNL_EXPR = `CASE WHEN action_type IN ('close','decrease','full_liquidation')
  THEN (CASE WHEN has_profit THEN 1 ELSE -1 END) * coalesce(pnl_usd_raw, 0)
  ELSE 0 END`;

interface LeaderRow {
  owner: string;
  trades: number;
  volumeUsd: number;
  pnlUsd: number;
  liquidations: number;
  maxFillUsd: number;
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("range");
  const range = q === "7d" ? "7d" : "24h";
  const interval = range === "7d" ? "7 days" : "24 hours";
  const pool = getJupiterPool();

  const [leaders, liquidations, whaleFills] = await Promise.all([
    pool
      .query(
        `SELECT owner, count(*)::int AS trades,
                sum(${VOLUME_EXPR})::float8 / ${USD_SCALE} AS volume_usd,
                sum(${PNL_EXPR})::float8 / ${USD_SCALE} AS pnl_usd,
                count(*) FILTER (WHERE action_type = 'full_liquidation')::int AS liquidations,
                max(${VOLUME_EXPR})::float8 / ${USD_SCALE} AS max_fill_usd
         FROM jupiter.actions
         WHERE action_type IN ${FILL_TYPES}
           AND block_time >= now() - interval '${interval}'
         GROUP BY 1`
      )
      .then(({ rows }) =>
        rows.map(
          (r): LeaderRow => ({
            owner: r.owner,
            trades: r.trades,
            volumeUsd: Number(r.volume_usd),
            pnlUsd: Number(r.pnl_usd),
            liquidations: r.liquidations,
            maxFillUsd: Number(r.max_fill_usd),
          })
        )
      ),
    pool
      .query(
        `SELECT block_time AS t, owner,
                details_jsonb->>'positionMint' AS mint, side,
                position_size_usd_raw::float8 / ${USD_SCALE} AS size_usd
         FROM jupiter.actions
         WHERE action_type = 'full_liquidation'
           AND block_time >= now() - interval '7 days'
         ORDER BY block_time DESC
         LIMIT 20`
      )
      .then(({ rows }) =>
        rows.map((r) => ({
          t: r.t.toISOString(),
          owner: r.owner,
          mint: r.mint,
          side: r.side,
          sizeUsd: Number(r.size_usd),
        }))
      ),
    pool
      .query(
        `SELECT block_time AS t, owner,
                details_jsonb->>'positionMint' AS mint, side, action_type,
                ${VOLUME_EXPR}::float8 / ${USD_SCALE} AS size_usd
         FROM jupiter.actions
         WHERE action_type IN ${FILL_TYPES}
           AND block_time >= now() - interval '${interval}'
         ORDER BY ${VOLUME_EXPR} DESC NULLS LAST
         LIMIT 20`
      )
      .then(({ rows }) =>
        rows.map((r) => ({
          t: r.t.toISOString(),
          owner: r.owner,
          mint: r.mint,
          side: r.side,
          action: r.action_type,
          sizeUsd: Number(r.size_usd),
        }))
      ),
  ]);

  const topVolume = [...leaders]
    .sort((a, b) => b.volumeUsd - a.volumeUsd)
    .slice(0, 20);
  const eligible = leaders.filter((r) => r.trades >= 5);
  const byPnl = [...eligible].sort((a, b) => b.pnlUsd - a.pnlUsd);
  const topPnl = byPnl.slice(0, 15);
  const bottomPnl = byPnl.slice(-15).reverse();

  const sMaxAge = range === "7d" ? 600 : 120;
  return NextResponse.json(
    { range, topVolume, topPnl, bottomPnl, liquidations, whaleFills },
    {
      headers: {
        "Cache-Control": `s-maxage=${sMaxAge}, stale-while-revalidate=${sMaxAge * 5}`,
      },
    }
  );
}
