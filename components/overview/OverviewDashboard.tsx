"use client";

import { useEffect, useState } from "react";
import { Stats } from "../StatCards";
import ComparisonVolumeChart from "./ComparisonVolumeChart";
import ComparisonOiChart from "./ComparisonOiChart";
import { formatNumber, formatUsd } from "@/lib/format";

interface ExchangeState {
  stats: Stats | null;
  error: string | null;
  slow: boolean;
}

function useExchangeStats(endpoint: string): ExchangeState {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let done = false;
    const timer = setTimeout(() => !done && setSlow(true), 5000);
    fetch(endpoint)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        done = true;
        setStats(d);
      })
      .catch((e) => {
        done = true;
        setError(String(e));
      })
      .finally(() => clearTimeout(timer));
    return () => clearTimeout(timer);
  }, [endpoint]);

  return { stats, error, slow };
}

function ExchangeCard({
  name,
  color,
  state,
}: {
  name: string;
  color: string;
  state: ExchangeState;
}) {
  const { stats, error, slow } = state;
  return (
    <div className="stat-card">
      <div className="label" style={{ color }}>
        {name}
      </div>
      {error ? (
        <div className="subtitle">Failed to load</div>
      ) : !stats ? (
        <div className="subtitle">
          {slow ? "Computing aggregates…" : "Loading…"}
        </div>
      ) : (
        <>
          <div className="value">{formatUsd(stats.volume24h)}</div>
          <div className="subtitle">
            24h volume · OI {formatUsd(stats.openInterestUsd)} ·{" "}
            {formatNumber(stats.trades24h)} trades
          </div>
        </>
      )}
    </div>
  );
}

export default function OverviewDashboard() {
  const phoenix = useExchangeStats("/api/phoenix/stats");
  const jupiter = useExchangeStats("/api/jupiter/stats");

  const both = phoenix.stats && jupiter.stats;
  const combinedVol = both
    ? phoenix.stats!.volume24h + jupiter.stats!.volume24h
    : null;
  const combinedOi = both
    ? phoenix.stats!.openInterestUsd + jupiter.stats!.openInterestUsd
    : null;
  const phoenixShare =
    both && combinedVol ? (phoenix.stats!.volume24h / combinedVol) * 100 : null;

  return (
    <div className="container">
      <div className="header">
        <div>
          <h1>Solana Perps Overview</h1>
          <div className="subtitle">
            Volume, open interest and trader analytics for Phoenix and Jupiter
            perpetuals.
          </div>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="label">Combined 24h Volume</div>
          <div className="value">
            {combinedVol != null ? formatUsd(combinedVol) : "…"}
          </div>
        </div>
        <div className="stat-card">
          <div className="label">Combined Open Interest</div>
          <div className="value">
            {combinedOi != null ? formatUsd(combinedOi) : "…"}
          </div>
        </div>
        <ExchangeCard name="Phoenix" color="#ff6b35" state={phoenix} />
        <ExchangeCard name="Jupiter" color="#3ddc97" state={jupiter} />
      </div>

      {phoenixShare != null && (
        <div className="note-banner">
          24h volume share: Phoenix {phoenixShare.toFixed(1)}% · Jupiter{" "}
          {(100 - phoenixShare).toFixed(1)}%
        </div>
      )}

      <div className="chart-grid">
        <ComparisonVolumeChart />
        <ComparisonOiChart />
      </div>

      <div className="footer">
        Data queried directly from the Phoenix and Jupiter mainnet databases.
        Use the search bar above to look up any trader wallet.
      </div>
    </div>
  );
}
