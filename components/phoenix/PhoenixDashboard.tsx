"use client";

import { useEffect, useState } from "react";
import StatCards, { Stats } from "../StatCards";
import OpenInterestChart from "../OpenInterestChart";
import VolumeChart from "../VolumeChart";
import MarketsTable, { MarketRow } from "../MarketsTable";

export default function PhoenixDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [markets, setMarkets] = useState<MarketRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/phoenix/stats")
      .then((r) => {
        if (!r.ok) throw new Error(`stats: HTTP ${r.status}`);
        return r.json();
      })
      .then(setStats)
      .catch((e) => setError(String(e)));
    fetch("/api/phoenix/markets")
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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="logo" src="/phoenix-mark-orange-sm.svg" alt="Phoenix" />
        <div>
          <h1>Phoenix Stats</h1>
          <div className="subtitle">
            Experience the new standard for trading perpetuals on Solana.
          </div>
        </div>
      </div>

      {error && <div className="error-banner">Failed to load data: {error}</div>}

      <StatCards stats={stats} />

      <div className="chart-grid">
        <OpenInterestChart />
        <VolumeChart />
      </div>

      <h2 className="section-title">Markets</h2>
      <MarketsTable markets={markets} />

      <div className="footer">
        Data sourced directly from the Phoenix mainnet database. Volume and open
        interest are denominated in USD.
      </div>
    </div>
  );
}
