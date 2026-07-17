import { NextRequest, NextResponse } from "next/server";
import { getPhoenixPool } from "@/lib/db";
import { buildBaseFeatures, RawFill } from "@/lib/traderProfile";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
// A mega-bot wallet has 3.58M taker rows; an unbounded scan takes ~60s. The
// most recent 5,000 trades resolve in ~2s and are plenty for profiling.
const SAMPLE_LIMIT = 5000;

export async function GET(
  _req: NextRequest,
  { params }: { params: { pubkey: string } }
) {
  const { pubkey } = params;
  if (!PUBKEY_RE.test(pubkey)) {
    return NextResponse.json({ error: "invalid pubkey" }, { status: 400 });
  }

  const pool = getPhoenixPool();
  const userRes = await pool.query("SELECT id FROM users WHERE pubkey = $1", [
    pubkey,
  ]);
  if (userRes.rows.length === 0) {
    return NextResponse.json({ found: false });
  }
  const userId = userRes.rows[0].id;

  const [tradesRes, pnlRes] = await Promise.all([
    pool.query(
      `SELECT t.side,
              t.base_amount::float8 AS base_amount,
              t.quote_amount::float8 AS quote_amount,
              t.transaction_timestamp,
              m.symbol
       FROM trades t
       JOIN markets m ON m.id = t.market_id
       WHERE t.taker_user_id = $1
       ORDER BY t.slot DESC
       LIMIT ${SAMPLE_LIMIT}`,
      [userId]
    ),
    pool.query(
      `SELECT datetime,
              sum(realized_pnl)::float8 / 1e6 AS realized_pnl,
              sum(funding_payment)::float8 / 1e6 AS funding,
              sum(total_taker_fee)::float8 / 1e6 AS fees
       FROM trader_pnl_daily
       WHERE user_id = $1
       GROUP BY 1
       ORDER BY 1`,
      [userId]
    ),
  ]);

  const rows = tradesRes.rows as {
    side: string;
    base_amount: number;
    quote_amount: number;
    transaction_timestamp: Date;
    symbol: string;
  }[];

  const fills: RawFill[] = rows.map((r) => ({
    ts: r.transaction_timestamp.getTime(),
    usd: r.quote_amount,
    side: r.side === "buy" ? "buy" : "sell",
    market: r.symbol,
  }));

  const sampleIsPartial = rows.length === SAMPLE_LIMIT;
  const features = buildBaseFeatures("phoenix", fills, sampleIsPartial);

  const pnlDaily = pnlRes.rows.map((r) => ({
    t: (r.datetime as Date).toISOString(),
    realizedPnl: Number(r.realized_pnl),
    funding: Number(r.funding),
    fees: Number(r.fees),
  }));
  if (pnlDaily.length > 0) {
    features.netPnlUsd = pnlDaily.reduce(
      (a, d) => a + d.realizedPnl + d.funding,
      0
    );
    features.totalFeesUsd = pnlDaily.reduce((a, d) => a + d.fees, 0);
  }

  return NextResponse.json({
    found: true,
    sample: {
      sampleSize: rows.length,
      sampleIsPartial,
      oldestSampledTrade:
        rows.length > 0
          ? rows[rows.length - 1].transaction_timestamp.toISOString()
          : null,
    },
    features,
    trades: rows.slice(0, 100).map((r) => ({
      t: r.transaction_timestamp.toISOString(),
      market: r.symbol,
      side: r.side,
      baseAmount: r.base_amount,
      quoteAmount: r.quote_amount,
      price: r.base_amount > 0 ? r.quote_amount / r.base_amount : null,
    })),
    pnlDaily,
    pnlAsOf: pnlDaily.length > 0 ? pnlDaily[pnlDaily.length - 1].t : null,
  });
}
