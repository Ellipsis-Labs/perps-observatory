"use client";

import { useState } from "react";
import { JUPITER_MINTS } from "@/lib/jupiter";
import { formatNumber, formatUsd } from "@/lib/format";
import { jupiterTags, JupiterLeaderRow } from "@/lib/discoverTags";
import WalletCell from "./WalletCell";
import type { DiscoverRange } from "./DiscoverView";

export interface JupiterEventRow {
  t: string;
  owner: string;
  mint: string | null;
  side: string;
  action?: string;
  sizeUsd: number;
}

export interface JupiterDiscover {
  range: DiscoverRange;
  topVolume: JupiterLeaderRow[];
  topPnl: JupiterLeaderRow[];
  bottomPnl: JupiterLeaderRow[];
  liquidations: JupiterEventRow[];
  whaleFills: JupiterEventRow[];
}

type Tab = "volume" | "winners" | "losers";

const TABS: { key: Tab; label: string }[] = [
  { key: "volume", label: "Volume" },
  { key: "winners", label: "Winners" },
  { key: "losers", label: "Losers" },
];

function mintSymbol(mint: string | null): string {
  return (mint && JUPITER_MINTS[mint]?.symbol) || "?";
}

export function relTime(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${Math.floor(s)}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function Pnl({ v }: { v: number }) {
  return (
    <td className={v >= 0 ? "pos" : "neg"}>
      {v >= 0 ? "+" : "−"}
      {formatUsd(Math.abs(v))}
    </td>
  );
}

function Loading() {
  return (
    <div className="table-wrap">
      <div className="chart-loading">Loading…</div>
    </div>
  );
}

export default function JupiterSection({
  data,
  loading,
  error,
  range,
  onRange,
}: {
  data: JupiterDiscover | null;
  loading: boolean;
  error: string | null;
  range: DiscoverRange;
  onRange: (r: DiscoverRange) => void;
}) {
  const [tab, setTab] = useState<Tab>("volume");
  const rangeDays = range === "7d" ? 7 : 1;

  const leaders =
    data == null
      ? null
      : tab === "volume"
        ? data.topVolume
        : tab === "winners"
          ? data.topPnl
          : data.bottomPnl;

  return (
    <>
      <div className="chart-header" style={{ marginBottom: 14 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          Jupiter Top Traders
        </h2>
        <div style={{ display: "flex", gap: 10 }}>
          <div className="range-toggle">
            {TABS.map((t) => (
              <button
                key={t.key}
                className={tab === t.key ? "active" : ""}
                onClick={() => setTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="range-toggle">
            {(["24h", "7d"] as const).map((r) => (
              <button
                key={r}
                className={range === r ? "active" : ""}
                onClick={() => onRange(r)}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="error-banner">Failed to load Jupiter data: {error}</div>}

      {loading || leaders == null ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="rank">#</th>
                <th>Wallet</th>
                <th>Trades</th>
                <th>Volume</th>
                <th>PnL</th>
                <th>Liqs</th>
                <th>Max Fill</th>
              </tr>
            </thead>
            <tbody>
              {leaders.map((r, i) => (
                <tr key={r.owner}>
                  <td className="rank">{i + 1}</td>
                  <td>
                    <WalletCell pubkey={r.owner} tags={jupiterTags(r, rangeDays)} />
                  </td>
                  <td>{formatNumber(r.trades)}</td>
                  <td>{formatUsd(r.volumeUsd)}</td>
                  <Pnl v={r.pnlUsd} />
                  <td className={r.liquidations > 0 ? "neg" : ""}>
                    {r.liquidations || "-"}
                  </td>
                  <td>{formatUsd(r.maxFillUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="chart-grid" style={{ marginTop: 24 }}>
        <div>
          <h2 className="section-title">Liquidation Feed</h2>
          <div className="note-banner">
            Most recent Jupiter full liquidations (last 7 days).
          </div>
          {data == null ? (
            <Loading />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Wallet</th>
                    <th>Market</th>
                    <th>Side</th>
                    <th>Size</th>
                  </tr>
                </thead>
                <tbody>
                  {data.liquidations.map((r, i) => (
                    <tr key={`${r.owner}-${r.t}-${i}`}>
                      <td title={new Date(r.t).toLocaleString()}>{relTime(r.t)}</td>
                      <td>
                        <WalletCell pubkey={r.owner} />
                      </td>
                      <td>{mintSymbol(r.mint)}-PERP</td>
                      <td className={r.side === "long" ? "pos" : "neg"}>{r.side}</td>
                      <td>{formatUsd(r.sizeUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div>
          <h2 className="section-title">Whale Fills</h2>
          <div className="note-banner">
            Largest single fills on Jupiter in the selected range ({range}).
          </div>
          {loading || data == null ? (
            <Loading />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Wallet</th>
                    <th>Market</th>
                    <th>Action</th>
                    <th>Side</th>
                    <th>Size</th>
                  </tr>
                </thead>
                <tbody>
                  {data.whaleFills.map((r, i) => (
                    <tr key={`${r.owner}-${r.t}-${i}`}>
                      <td title={new Date(r.t).toLocaleString()}>{relTime(r.t)}</td>
                      <td>
                        <WalletCell pubkey={r.owner} />
                      </td>
                      <td>{mintSymbol(r.mint)}-PERP</td>
                      <td>{r.action?.replace("_", " ")}</td>
                      <td className={r.side === "long" ? "pos" : "neg"}>{r.side}</td>
                      <td>{formatUsd(r.sizeUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
