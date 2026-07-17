"use client";

import { useEffect, useState } from "react";
import StatCards, { Stats } from "../StatCards";
import OpenInterestChart from "../OpenInterestChart";
import VolumeChart from "../VolumeChart";
import MarketsTable, { MarketRow } from "../MarketsTable";

export default function JupiterDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [markets, setMarkets] = useState<MarketRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/jupiter/stats")
      .then((r) => {
        if (!r.ok) throw new Error(`stats: HTTP ${r.status}`);
        return r.json();
      })
      .then(setStats)
      .catch((e) => setError(String(e)));
    fetch("/api/jupiter/markets")
      .then((r) => {
        if (!r.ok) throw new Error(`markets: HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setMarkets(d.markets))
      .catch((e) => setError(String(e)));
  }, []);

  return (
    <div className="container">
      <div className="header">
        <div>
          <h1>Jupiter Perps Stats</h1>
          <div className="subtitle">
            Volume and open interest for Jupiter perpetuals on Solana.
          </div>
        </div>
      </div>

      {error && <div className="error-banner">Failed to load data: {error}</div>}

      <StatCards stats={stats} />

      <div className="chart-grid">
        <OpenInterestChart
          endpoint="/api/jupiter/open-interest"
          color="#3ddc97"
          note="Approximate — reconstructed from position events since 2025-11-21; anchored to current reconstructed open interest."
        />
        <VolumeChart endpoint="/api/jupiter/volume" />
      </div>

      <h2 className="section-title">Markets</h2>
      <MarketsTable markets={markets} />

      <div className="footer">
        Data sourced directly from the Jupiter perps mainnet database (indexed
        since 2025-11-21). Volume and open interest are denominated in USD.
        Heavy aggregates are cached for up to an hour.
      </div>
    </div>
  );
}
