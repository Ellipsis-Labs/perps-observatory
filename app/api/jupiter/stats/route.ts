import { NextResponse } from "next/server";
import { getJupiterPool } from "@/lib/db";
import { FILL_TYPES, JUPITER_MINTS, USD_SCALE, VOLUME_EXPR } from "@/lib/jupiter";
import { getJupiterCurrentOi } from "@/lib/jupiterCache";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  const pool = getJupiterPool();
  const [volume, oi] = await Promise.all([
    pool.query(`
      SELECT COALESCE(sum(${VOLUME_EXPR}), 0)::float8 / ${USD_SCALE} AS volume_24h,
             count(*)::int AS trades_24h
      FROM jupiter.actions
      WHERE action_type IN ${FILL_TYPES}
        AND block_time >= now() - interval '24 hours'
    `),
    getJupiterCurrentOi(),
  ]);

  return NextResponse.json(
    {
      volume24h: Number(volume.rows[0].volume_24h),
      trades24h: Number(volume.rows[0].trades_24h),
      openInterestUsd: oi.totalOiUsd,
      openInterestAsOf: oi.asOf,
      openPositions: oi.openPositions,
      activeMarkets: Object.keys(JUPITER_MINTS).length,
    },
    { headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate=300" } }
  );
}
