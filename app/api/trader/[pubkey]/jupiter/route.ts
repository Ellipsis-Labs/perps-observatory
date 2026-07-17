import { NextRequest, NextResponse } from "next/server";
import { getJupiterPool } from "@/lib/db";
import { FILL_TYPES, JUPITER_MINTS } from "@/lib/jupiter";
import { buildBaseFeatures, RawFill } from "@/lib/traderProfile";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SAMPLE_LIMIT = 10000;

interface FillRow {
  action_type: string;
  block_time: Date;
  side: string | null;
  request_type: string | null;
  is_full_close: boolean | null;
  has_profit: boolean | null;
  position_key: string | null;
  size_usd: number | null;
  pos_size_usd: number | null;
  pnl_usd: number | null;
  fee_usd: number | null;
  price_usd: number | null;
  mint: string | null;
}

/** Direction of exposure change: opening a long or closing a short buys. */
function exposureSide(r: FillRow): "buy" | "sell" | null {
  if (!r.side) return null;
  const opening = r.action_type === "open" || r.action_type === "increase";
  if (r.side === "long") return opening ? "buy" : "sell";
  if (r.side === "short") return opening ? "sell" : "buy";
  return null;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { pubkey: string } }
) {
  const { pubkey } = params;
  if (!PUBKEY_RE.test(pubkey)) {
    return NextResponse.json({ error: "invalid pubkey" }, { status: 400 });
  }

  const { rows } = await getJupiterPool().query(
    `SELECT action_type, block_time, side, request_type, is_full_close, has_profit,
            position_key,
            size_usd_delta_raw::float8 / 1e6 AS size_usd,
            position_size_usd_raw::float8 / 1e6 AS pos_size_usd,
            pnl_usd_raw::float8 / 1e6 AS pnl_usd,
            fee_usd_raw::float8 / 1e6 AS fee_usd,
            execution_price_usd_raw::float8 / 1e6 AS price_usd,
            details_jsonb->>'positionMint' AS mint
     FROM jupiter.actions
     WHERE owner = $1 AND action_type IN ${FILL_TYPES}
     ORDER BY block_time DESC
     LIMIT ${SAMPLE_LIMIT}`,
    [pubkey]
  );
  const fillRows = rows as FillRow[];
  if (fillRows.length === 0) {
    return NextResponse.json({ found: false });
  }

  const symbolOf = (mint: string | null) =>
    (mint && JUPITER_MINTS[mint]?.symbol) || mint || "UNKNOWN";
  const notionalOf = (r: FillRow) => r.size_usd ?? r.pos_size_usd ?? 0;

  const fills: RawFill[] = fillRows.map((r) => ({
    ts: r.block_time.getTime(),
    usd: notionalOf(r),
    side: exposureSide(r),
    market: symbolOf(r.mint),
  }));
  const sampleIsPartial = fillRows.length === SAMPLE_LIMIT;
  const features = buildBaseFeatures("jupiter", fills, sampleIsPartial);

  // ---- Position lifecycles (grouped by position_key, ascending in time) ----
  const asc = [...fillRows].reverse();
  interface Lifecycle {
    openTs: number | null;
    pnl: number;
    fees: number;
    volume: number;
  }
  const active = new Map<string, Lifecycle>();
  const holds: number[] = [];
  let quickRoundTrips = 0;
  let closedPositions = 0;
  let liquidations = 0;
  let wins = 0;
  let netPnlUsd = 0;
  let totalFeesUsd = 0;
  let closeEvents = 0;
  let triggerCloseEvents = 0;

  for (const r of asc) {
    const key = r.position_key ?? "?";
    let lc = active.get(key);
    if (!lc || r.action_type === "open") {
      lc = { openTs: r.action_type === "open" ? r.block_time.getTime() : null, pnl: 0, fees: 0, volume: 0 };
      active.set(key, lc);
    }
    lc.volume += notionalOf(r);
    if (r.fee_usd != null) {
      lc.fees += r.fee_usd;
      totalFeesUsd += r.fee_usd;
    }
    if (r.pnl_usd != null && (r.action_type === "close" || r.action_type === "decrease" || r.action_type === "full_liquidation")) {
      const signed = (r.has_profit ? 1 : -1) * Math.abs(r.pnl_usd);
      lc.pnl += signed;
      netPnlUsd += signed;
    }
    if (r.action_type === "close" || r.action_type === "decrease") {
      closeEvents++;
      if (r.request_type === "trigger") triggerCloseEvents++;
    }

    const fullyClosed =
      r.action_type === "full_liquidation" || r.is_full_close === true;
    if (fullyClosed) {
      closedPositions++;
      if (r.action_type === "full_liquidation") liquidations++;
      if (lc.pnl > 0) wins++;
      if (lc.openTs !== null) {
        const holdMin = (r.block_time.getTime() - lc.openTs) / 60_000;
        holds.push(holdMin);
        // Wash W3: fast round trip whose PnL is roughly just the fees paid.
        if (
          holdMin < 10 &&
          Math.abs(lc.pnl) <= lc.fees + 0.0005 * Math.max(lc.volume, 1)
        ) {
          quickRoundTrips++;
        }
      }
      active.delete(key);
    }
  }

  holds.sort((a, b) => a - b);
  features.medianHoldMinutes = holds.length
    ? holds[Math.floor((holds.length - 1) / 2)]
    : null;
  features.liquidations = liquidations;
  features.closedPositions = closedPositions;
  features.quickRoundTripShare =
    closedPositions >= 5 ? quickRoundTrips / closedPositions : null;
  features.tpslShare = closeEvents >= 5 ? triggerCloseEvents / closeEvents : null;
  features.limitOrderShare = null; // order_type is not populated on fill events
  features.winRate = closedPositions >= 5 ? wins / closedPositions : null;
  features.netPnlUsd = netPnlUsd;
  features.totalFeesUsd = totalFeesUsd;

  return NextResponse.json({
    found: true,
    sample: {
      sampleSize: fillRows.length,
      sampleIsPartial,
      oldestSampledTrade: asc[0].block_time.toISOString(),
    },
    features,
    openPositions: active.size,
    trades: fillRows.slice(0, 100).map((r) => ({
      t: r.block_time.toISOString(),
      market: symbolOf(r.mint),
      side: r.side,
      action: r.action_type,
      sizeUsd: notionalOf(r),
      price: r.price_usd,
      pnlUsd:
        r.pnl_usd != null && r.action_type !== "open" && r.action_type !== "increase"
          ? (r.has_profit ? 1 : -1) * Math.abs(r.pnl_usd)
          : null,
    })),
  });
}
