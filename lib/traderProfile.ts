// Pure-TS trader feature extraction + trait classification.
// No pg imports — runs on the server inside trader API routes (feature
// building) and on the client (classification over merged features).

export type Platform = "phoenix" | "jupiter";

export interface RawFill {
  ts: number; // epoch ms
  usd: number; // notional in USD
  side: "buy" | "sell" | null; // direction of exposure change
  market: string;
}

export interface TraderFeatures {
  platform: Platform;
  tradeCount: number;
  sampleIsPartial: boolean;
  sampleSpanDays: number;
  tradesPerDay: number;
  firstTradeAt: string | null;
  lastTradeAt: string | null;
  medianGapSec: number | null;
  gapCv: number | null; // coefficient of variation of inter-trade gaps
  hourHistogram: number[]; // 24 UTC hourly buckets
  activeHours: number;
  topHourShare: number;
  medianTradeUsd: number;
  p90TradeUsd: number;
  flipRate: number | null; // share of consecutive fills flipping direction
  totalVolumeUsd: number;
  perMarket: { market: string; volumeUsd: number; trades: number }[];
  // Wash-trade inputs
  quickOppositeShare: number | null; // opposite side within 60s, size within 1%
  minNetGrossRatio: number | null; // min over markets of |net signed usd| / gross
  netPnlUsd: number | null;
  totalFeesUsd: number | null;
  // Jupiter-only (position lifecycles)
  medianHoldMinutes?: number | null;
  liquidations?: number;
  closedPositions?: number;
  quickRoundTripShare?: number | null; // open -> full close < 10min, pnl ~ -fees
  limitOrderShare?: number | null;
  tpslShare?: number | null;
  winRate?: number | null;
}

// ---------------------------------------------------------------------------
// Small math helpers

function quantile(sortedAsc: number[], q: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.min(
    sortedAsc.length - 1,
    Math.max(0, Math.floor(q * (sortedAsc.length - 1)))
  );
  return sortedAsc[idx];
}

function circularWindowSums(hist: number[], w: number): number[] {
  const n = hist.length;
  const sums = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < w; k++) s += hist[(i + k) % n];
    sums[i] = s;
  }
  return sums;
}

/** Lowest-activity circular window of width w. */
function minWindow(hist: number[], w: number): { start: number; sum: number } {
  const sums = circularWindowSums(hist, w);
  let best = 0;
  for (let i = 1; i < sums.length; i++) if (sums[i] < sums[best]) best = i;
  return { start: best, sum: sums[best] };
}

// ---------------------------------------------------------------------------
// Feature building (shared by both platform routes)

export function buildBaseFeatures(
  platform: Platform,
  fillsInput: RawFill[],
  sampleIsPartial: boolean
): TraderFeatures {
  const fills = [...fillsInput].sort((a, b) => a.ts - b.ts);
  const n = fills.length;

  const hourHistogram = new Array<number>(24).fill(0);
  let totalVolumeUsd = 0;
  const perMarket = new Map<string, { volumeUsd: number; trades: number; net: number }>();
  const sizes: number[] = [];

  for (const f of fills) {
    hourHistogram[new Date(f.ts).getUTCHours()]++;
    totalVolumeUsd += f.usd;
    sizes.push(f.usd);
    const m = perMarket.get(f.market) ?? { volumeUsd: 0, trades: 0, net: 0 };
    m.volumeUsd += f.usd;
    m.trades++;
    if (f.side) m.net += f.side === "buy" ? f.usd : -f.usd;
    perMarket.set(f.market, m);
  }
  sizes.sort((a, b) => a - b);

  // Inter-trade gaps
  const gaps: number[] = [];
  for (let i = 1; i < n; i++) gaps.push((fills[i].ts - fills[i - 1].ts) / 1000);
  const gapsSorted = [...gaps].sort((a, b) => a - b);
  let gapCv: number | null = null;
  if (gaps.length >= 10) {
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    if (mean > 0) {
      const variance =
        gaps.reduce((a, b) => a + (b - mean) * (b - mean), 0) / gaps.length;
      gapCv = Math.sqrt(variance) / mean;
    }
  }

  // Direction flips + quick opposite-side pairs (wash W2)
  let flips = 0;
  let sidedPairs = 0;
  let quickOpposite = 0;
  for (let i = 1; i < n; i++) {
    const a = fills[i - 1];
    const b = fills[i];
    if (!a.side || !b.side) continue;
    sidedPairs++;
    if (a.side !== b.side) {
      flips++;
      const gapSec = (b.ts - a.ts) / 1000;
      if (gapSec <= 60 && Math.abs(a.usd - b.usd) <= 0.01 * Math.max(a.usd, b.usd)) {
        quickOpposite++;
      }
    }
  }

  // Wash W4: per-market |net| / gross, over markets with meaningful volume
  let minNetGrossRatio: number | null = null;
  for (const m of perMarket.values()) {
    if (m.volumeUsd < Math.max(10_000, totalVolumeUsd * 0.05)) continue;
    const ratio = Math.abs(m.net) / m.volumeUsd;
    if (minNetGrossRatio === null || ratio < minNetGrossRatio) {
      minNetGrossRatio = ratio;
    }
  }

  const spanMs = n >= 2 ? fills[n - 1].ts - fills[0].ts : 0;
  const sampleSpanDays = spanMs / 86_400_000;
  const activeHours = hourHistogram.filter((c) => c > 0).length;
  const maxHour = Math.max(0, ...hourHistogram);

  return {
    platform,
    tradeCount: n,
    sampleIsPartial,
    sampleSpanDays,
    tradesPerDay: sampleSpanDays > 0.01 ? n / sampleSpanDays : n,
    firstTradeAt: n ? new Date(fills[0].ts).toISOString() : null,
    lastTradeAt: n ? new Date(fills[n - 1].ts).toISOString() : null,
    medianGapSec: gapsSorted.length ? quantile(gapsSorted, 0.5) : null,
    gapCv,
    hourHistogram,
    activeHours,
    topHourShare: n > 0 ? maxHour / n : 0,
    medianTradeUsd: quantile(sizes, 0.5),
    p90TradeUsd: quantile(sizes, 0.9),
    flipRate: sidedPairs >= 10 ? flips / sidedPairs : null,
    totalVolumeUsd,
    perMarket: Array.from(perMarket.entries())
      .map(([market, m]) => ({ market, volumeUsd: m.volumeUsd, trades: m.trades }))
      .sort((a, b) => b.volumeUsd - a.volumeUsd),
    quickOppositeShare: sidedPairs >= 50 ? quickOpposite / sidedPairs : null,
    minNetGrossRatio,
    netPnlUsd: null,
    totalFeesUsd: null,
  };
}

// ---------------------------------------------------------------------------
// Classification

export interface TimezoneGuess {
  utcOffset: number;
  label: string;
  confidence: "high" | "medium";
  sleepStartUtc: number; // inclusive hour
  sleepEndUtc: number; // exclusive hour
}

export type SizeTier = "shrimp" | "fish" | "dolphin" | "shark" | "whale";

export interface Classification {
  bot: { verdict: "bot" | "human" | "uncertain"; evidence: string[] };
  timezone: TimezoneGuess | null;
  sizeTier: { tier: SizeTier; medianTradeUsd: number };
  profile: { label: string; evidence: string[] };
  wash: { fired: number; total: number; evidence: string[]; notes: string[] };
}

const fmtUsd = (v: number) =>
  v >= 1e6
    ? `$${(v / 1e6).toFixed(1)}M`
    : v >= 1e3
      ? `$${(v / 1e3).toFixed(1)}K`
      : `$${v.toFixed(0)}`;

function sleepWindowExists(hist: number[], total: number): boolean {
  if (total < 30) return false;
  const mean = total / 24;
  // Any >=5h circular window below 20% of its expected share.
  const { sum } = minWindow(hist, 5);
  return sum < 0.2 * mean * 5;
}

export function classify(featureSets: TraderFeatures[]): Classification {
  const fs = featureSets.filter((f) => f.tradeCount > 0);
  const totalTrades = fs.reduce((a, f) => a + f.tradeCount, 0);
  const combinedHist = new Array<number>(24).fill(0);
  for (const f of fs) f.hourHistogram.forEach((c, i) => (combinedHist[i] += c));
  const maxSpanDays = Math.max(0, ...fs.map((f) => f.sampleSpanDays));

  // ---- Bot vs human ----
  const botSignals = new Map<string, string>();
  for (const f of fs) {
    const p = f.platform;
    if (f.gapCv !== null && f.gapCv < 0.5 && f.tradeCount >= 200) {
      botSignals.set(
        "metronome",
        `${p}: metronomic cadence (gap CV ${f.gapCv.toFixed(2)} over ${f.tradeCount} trades)`
      );
    }
    if (f.activeHours >= 22 && f.sampleSpanDays >= 3) {
      const mean = f.tradeCount / 24;
      const { sum } = minWindow(f.hourHistogram, 5);
      if (sum >= 0.2 * mean * 5) {
        botSignals.set(
          "always-on",
          `${p}: active ${f.activeHours}/24 UTC hours with no sleep lull`
        );
      }
    }
    if (f.medianGapSec !== null && f.medianGapSec < 60 && f.tradeCount >= 50) {
      botSignals.set(
        "rapid-fire",
        `${p}: median gap between trades ${f.medianGapSec.toFixed(0)}s`
      );
    }
    if (f.tradesPerDay > 500 && f.sampleSpanDays >= 1) {
      botSignals.set("volume", `${p}: ${f.tradesPerDay.toFixed(0)} trades/day`);
    }
    if (
      f.platform === "jupiter" &&
      f.limitOrderShare != null &&
      f.limitOrderShare > 0.8 &&
      (f.tpslShare ?? 0) < 0.05 &&
      f.tradeCount >= 100
    ) {
      botSignals.set(
        "api-flow",
        `jupiter: ${(f.limitOrderShare * 100).toFixed(0)}% limit orders, no TP/SL usage`
      );
    }
  }
  const sleepy = sleepWindowExists(combinedHist, totalTrades);
  let botVerdict: Classification["bot"];
  if (botSignals.size >= 2) {
    botVerdict = { verdict: "bot", evidence: [...botSignals.values()] };
  } else if (botSignals.size === 0 && sleepy) {
    botVerdict = {
      verdict: "human",
      evidence: ["clear daily low-activity (sleep) window", "no automation signals"],
    };
  } else {
    botVerdict = {
      verdict: "uncertain",
      evidence:
        botSignals.size > 0
          ? [...botSignals.values(), "only one automation signal — inconclusive"]
          : ["no automation signals, but no clear sleep window either"],
    };
  }

  // ---- Timezone (diurnal humans only) ----
  let timezone: TimezoneGuess | null = null;
  if (botVerdict.verdict === "human" && totalTrades >= 200 && maxSpanDays >= 7) {
    const { start, sum } = minWindow(combinedHist, 7);
    const expected = (totalTrades / 24) * 7;
    const conf: "high" | "medium" | null =
      sum < 0.1 * expected ? "high" : sum < 0.25 * expected ? "medium" : null;
    if (conf) {
      const midUtc = (start + 3.5) % 24;
      // Assume mid-sleep ~= 03:30 local.
      let offset = Math.round(3.5 - midUtc);
      if (offset <= -12) offset += 24;
      if (offset > 12) offset -= 24;
      const label =
        offset >= -11 && offset <= -3
          ? "Americas"
          : offset >= -2 && offset <= 4
            ? "Europe / Africa"
            : "Asia / Oceania";
      timezone = {
        utcOffset: offset,
        label,
        confidence: conf,
        sleepStartUtc: start,
        sleepEndUtc: (start + 7) % 24,
      };
    }
  }

  // ---- Size tier ----
  let medianTradeUsd = 0;
  if (fs.length === 1) medianTradeUsd = fs[0].medianTradeUsd;
  else if (fs.length > 1) {
    // Volume-weighted blend of per-platform medians (approximation).
    const totVol = fs.reduce((a, f) => a + f.totalVolumeUsd, 0);
    medianTradeUsd = totVol
      ? fs.reduce((a, f) => a + f.medianTradeUsd * f.totalVolumeUsd, 0) / totVol
      : Math.max(...fs.map((f) => f.medianTradeUsd));
  }
  const tier: SizeTier =
    medianTradeUsd >= 100_000
      ? "whale"
      : medianTradeUsd >= 10_000
        ? "shark"
        : medianTradeUsd >= 1_000
          ? "dolphin"
          : medianTradeUsd >= 100
            ? "fish"
            : "shrimp";

  // ---- Wash signals ----
  const washEvidence: string[] = [];
  const washNotes: string[] = [];
  const washFired = new Set<string>();
  for (const f of fs) {
    if (
      f.totalVolumeUsd > 1_000_000 &&
      f.netPnlUsd !== null &&
      Math.abs(f.netPnlUsd) / f.totalVolumeUsd < 0.001
    ) {
      washFired.add("w1");
      washEvidence.push(
        `${f.platform}: ${fmtUsd(f.totalVolumeUsd)} volume with near-zero net PnL (${fmtUsd(f.netPnlUsd)})`
      );
    }
    if (f.quickOppositeShare !== null && f.quickOppositeShare > 0.25) {
      washFired.add("w2");
      washEvidence.push(
        `${f.platform}: ${(f.quickOppositeShare * 100).toFixed(0)}% of trades are near-identical opposite-side pairs within 60s`
      );
    }
    if (
      f.platform === "jupiter" &&
      f.quickRoundTripShare != null &&
      f.quickRoundTripShare > 0.5 &&
      (f.closedPositions ?? 0) >= 10
    ) {
      washFired.add("w3");
      washEvidence.push(
        `jupiter: ${(f.quickRoundTripShare * 100).toFixed(0)}% of positions are sub-10-minute round trips with PnL ~ -fees`
      );
    }
    if (
      f.minNetGrossRatio !== null &&
      f.minNetGrossRatio < 0.02 &&
      f.totalVolumeUsd > 100_000
    ) {
      washFired.add("w4");
      washEvidence.push(
        `${f.platform}: net directional exposure < 2% of gross volume in a top market`
      );
    }
  }
  if (fs.some((f) => f.platform === "phoenix")) {
    washNotes.push(
      "Phoenix trades are taker-only: self-crossing (maker vs own taker) is invisible to these checks."
    );
  }

  // ---- Profile class (first match wins) ----
  const jup = fs.find((f) => f.platform === "jupiter");
  const now = Date.now();
  const lastTradeMs = Math.max(
    0,
    ...fs.map((f) => (f.lastTradeAt ? Date.parse(f.lastTradeAt) : 0))
  );
  const isBot = botVerdict.verdict === "bot";
  const medianGapMin = Math.min(
    ...fs.map((f) => f.medianGapSec ?? Infinity)
  );
  const bestFlip = Math.max(0, ...fs.map((f) => f.flipRate ?? 0));
  const hold = jup?.medianHoldMinutes ?? null;
  const liqs = jup?.liquidations ?? 0;
  const closed = jup?.closedPositions ?? 0;
  const combinedTradesPerDay = fs.reduce((a, f) => a + f.tradesPerDay, 0);

  let profile: Classification["profile"];
  if (totalTrades === 0) {
    profile = { label: "No activity", evidence: [] };
  } else if (now - lastTradeMs > 30 * 86_400_000) {
    profile = {
      label: "Dormant",
      evidence: [`last trade ${((now - lastTradeMs) / 86_400_000).toFixed(0)} days ago`],
    };
  } else if (totalTrades <= 5 && !fs.some((f) => f.sampleIsPartial)) {
    profile = {
      label: "One-shot punter",
      evidence: [`only ${totalTrades} lifetime trades`],
    };
  } else if (isBot && (medianGapMin < 60 || (hold !== null && hold < 5)) && bestFlip > 0.4) {
    profile = {
      label: "HFT / market-maker bot",
      evidence: [
        medianGapMin < 60 ? `median trade gap ${medianGapMin.toFixed(0)}s` : `median hold ${hold?.toFixed(1)}min`,
        `direction flip rate ${(bestFlip * 100).toFixed(0)}%`,
      ],
    };
  } else if (washFired.size >= 2) {
    profile = {
      label: "Wash trader / points farmer",
      evidence: washEvidence,
    };
  } else if (liqs >= 3 || (closed >= 10 && liqs / closed > 0.05)) {
    profile = {
      label: "Liquidation-prone degen",
      evidence: [`${liqs} liquidations across ${closed} closed positions`],
    };
  } else if (
    (hold !== null && hold < 60) ||
    (medianGapMin < 900 && bestFlip > 0.3)
  ) {
    profile = {
      label: "Scalper",
      evidence:
        hold !== null && hold < 60
          ? [`median hold ${hold.toFixed(0)} minutes`]
          : [`median gap ${(medianGapMin / 60).toFixed(0)}min with ${(bestFlip * 100).toFixed(0)}% flips`],
    };
  } else if ((hold !== null && hold > 1440) || combinedTradesPerDay < 3) {
    profile = {
      label: "Position / swing holder",
      evidence:
        hold !== null && hold > 1440
          ? [`median hold ${(hold / 1440).toFixed(1)} days`]
          : [`${combinedTradesPerDay.toFixed(1)} trades/day`],
    };
  } else {
    profile = { label: "Active trader", evidence: [] };
  }

  return {
    bot: botVerdict,
    timezone,
    sizeTier: { tier, medianTradeUsd },
    profile,
    wash: { fired: washFired.size, total: 4, evidence: washEvidence, notes: washNotes },
  };
}
