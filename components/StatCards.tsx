"use client";

import { formatNumber, formatUsd } from "@/lib/format";

export interface Stats {
  volume24h: number;
  trades24h: number;
  openInterestUsd: number;
  activeMarkets: number;
}

export default function StatCards({ stats }: { stats: Stats | null }) {
  const cards = [
    {
      label: "24h Trading Volume",
      value: stats ? formatUsd(stats.volume24h) : "…",
    },
    {
      label: "Open Interest",
      value: stats ? formatUsd(stats.openInterestUsd) : "…",
    },
    {
      label: "24h Trades",
      value: stats ? formatNumber(stats.trades24h) : "…",
    },
    {
      label: "Active Markets",
      value: stats ? String(stats.activeMarkets) : "…",
    },
  ];

  return (
    <div className="stat-grid">
      {cards.map((c) => (
        <div className="stat-card" key={c.label}>
          <div className="label">{c.label}</div>
          <div className="value">{c.value}</div>
        </div>
      ))}
    </div>
  );
}
