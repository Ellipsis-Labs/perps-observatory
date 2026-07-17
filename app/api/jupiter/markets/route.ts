import { NextResponse } from "next/server";
import { getJupiterPool } from "@/lib/db";
import { FILL_TYPES, JUPITER_MINTS, USD_SCALE, VOLUME_EXPR } from "@/lib/jupiter";
import { getJupiterCurrentOi } from "@/lib/jupiterCache";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  const pool = getJupiterPool();
  const [vol24, lastPrice, prevPrice, oi] = await Promise.all([
    pool.query(`
      SELECT details_jsonb->>'positionMint' AS mint,
             sum(${VOLUME_EXPR})::float8 / ${USD_SCALE} AS vol_24h,
             count(*)::int AS trades_24h
      FROM jupiter.actions
      WHERE action_type IN ${FILL_TYPES}
        AND block_time >= now() - interval '24 hours'
      GROUP BY 1
    `),
    pool.query(`
      SELECT DISTINCT ON (details_jsonb->>'positionMint')
             details_jsonb->>'positionMint' AS mint,
             execution_price_usd_raw::float8 / ${USD_SCALE} AS price
      FROM jupiter.actions
      WHERE action_type IN ${FILL_TYPES}
        AND execution_price_usd_raw IS NOT NULL
        AND block_time >= now() - interval '6 hours'
      ORDER BY details_jsonb->>'positionMint', block_time DESC
    `),
    pool.query(`
      SELECT DISTINCT ON (details_jsonb->>'positionMint')
             details_jsonb->>'positionMint' AS mint,
             execution_price_usd_raw::float8 / ${USD_SCALE} AS price
      FROM jupiter.actions
      WHERE action_type IN ${FILL_TYPES}
        AND execution_price_usd_raw IS NOT NULL
        AND block_time BETWEEN now() - interval '25 hours' AND now() - interval '24 hours'
      ORDER BY details_jsonb->>'positionMint', block_time DESC
    `),
    getJupiterCurrentOi(),
  ]);

  const volByMint = new Map(vol24.rows.map((r) => [r.mint, r]));
  const lastByMint = new Map(lastPrice.rows.map((r) => [r.mint, Number(r.price)]));
  const prevByMint = new Map(prevPrice.rows.map((r) => [r.mint, Number(r.price)]));

  const markets = Object.entries(JUPITER_MINTS).map(([mint, meta]) => {
    const v = volByMint.get(mint);
    const last = lastByMint.get(mint) ?? null;
    const prev = prevByMint.get(mint) ?? null;
    return {
      symbol: meta.symbol,
      logoUri: null,
      color: meta.color,
      price: last,
      oiUsd: oi.perMint[mint]?.oiUsd ?? 0,
      vol24h: v ? Number(v.vol_24h) : 0,
      trades24h: v ? Number(v.trades_24h) : 0,
      change24h:
        last != null && prev != null && prev > 0
          ? ((last - prev) / prev) * 100
          : null,
    };
  });

  return NextResponse.json(
    { markets },
    { headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate=300" } }
  );
}
