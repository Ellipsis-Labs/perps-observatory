"use client";

import type { TraderFeatures } from "@/lib/traderProfile";
import { formatNumber, formatUsd } from "@/lib/format";

function fmtDuration(minutes: number): string {
  if (minutes < 1) return `${(minutes * 60).toFixed(0)}s`;
  if (minutes < 60) return `${minutes.toFixed(0)}m`;
  if (minutes < 1440) return `${(minutes / 60).toFixed(1)}h`;
  return `${(minutes / 1440).toFixed(1)}d`;
}

export default function PlatformStatGrid({
  features,
}: {
  features: TraderFeatures;
}) {
  const f = features;
  const cards: { label: string; value: string; sub?: string }[] = [
    {
      label: f.sampleIsPartial ? "Volume (sampled)" : "Volume",
      value: formatUsd(f.totalVolumeUsd),
      sub: `${formatNumber(f.tradeCount)} trades`,
    },
    {
      label: "Median Trade",
      value: formatUsd(f.medianTradeUsd),
      sub: `p90 ${formatUsd(f.p90TradeUsd)}`,
    },
    {
      label: "Cadence",
      value:
        f.medianGapSec !== null ? fmtDuration(f.medianGapSec / 60) : "—",
      sub: `${f.tradesPerDay.toFixed(1)} trades/day`,
    },
  ];

  if (f.platform === "jupiter") {
    cards.push({
      label: "Median Hold",
      value:
        f.medianHoldMinutes != null ? fmtDuration(f.medianHoldMinutes) : "—",
      sub:
        f.closedPositions != null
          ? `${f.closedPositions} closed positions`
          : undefined,
    });
    cards.push({
      label: "Net PnL",
      value: f.netPnlUsd != null ? formatUsd(f.netPnlUsd) : "—",
      sub:
        f.winRate != null
          ? `${(f.winRate * 100).toFixed(0)}% wins · fees ${formatUsd(f.totalFeesUsd ?? 0)}`
          : undefined,
    });
    cards.push({
      label: "Liquidations",
      value: String(f.liquidations ?? 0),
      sub:
        f.tpslShare != null
          ? `${(f.tpslShare * 100).toFixed(0)}% TP/SL closes`
          : undefined,
    });
  } else {
    cards.push({
      label: "Direction Flips",
      value: f.flipRate !== null ? `${(f.flipRate * 100).toFixed(0)}%` : "—",
      sub: "of consecutive trades",
    });
    if (f.netPnlUsd !== null) {
      cards.push({
        label: "Lifetime PnL",
        value: formatUsd(f.netPnlUsd),
        sub: `fees ${formatUsd(f.totalFeesUsd ?? 0)} (stale source)`,
      });
    }
    cards.push({
      label: "Top Market",
      value: f.perMarket[0]?.market ?? "—",
      sub: f.perMarket[0]
        ? `${formatUsd(f.perMarket[0].volumeUsd)} sampled`
        : undefined,
    });
  }

  return (
    <div className="stat-grid">
      {cards.map((c) => (
        <div className="stat-card" key={c.label}>
          <div className="label">{c.label}</div>
          <div className="value">{c.value}</div>
          {c.sub && <div className="subtitle">{c.sub}</div>}
        </div>
      ))}
    </div>
  );
}
