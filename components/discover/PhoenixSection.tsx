"use client";

import { useState } from "react";
import { formatNumber, formatUsd } from "@/lib/format";
import { phoenixTags, PhoenixActiveRow } from "@/lib/discoverTags";
import WalletCell from "./WalletCell";
import { relTime } from "./JupiterSection";

export interface PhoenixPositionRow {
  pubkey: string;
  symbol: string;
  side: "long" | "short";
  baseSize: number;
  usdValue: number;
}

export interface PhoenixPnlRow {
  pubkey: string;
  pnlUsd: number;
  feesUsd: number;
}

export interface PhoenixDiscover {
  activeTakers: PhoenixActiveRow[];
  tradeWindow: number;
  windowStart: string | null;
  largestPositions: PhoenixPositionRow[];
  pnlWinners: PhoenixPnlRow[];
  pnlLosers: PhoenixPnlRow[];
  pnlAsOf: string | null;
}

function Loading() {
  return (
    <div className="table-wrap">
      <div className="chart-loading">Loading…</div>
    </div>
  );
}

export default function PhoenixSection({
  data,
  error,
}: {
  data: PhoenixDiscover | null;
  error: string | null;
}) {
  const [pnlTab, setPnlTab] = useState<"winners" | "losers">("winners");
  const pnlRows =
    data == null ? null : pnlTab === "winners" ? data.pnlWinners : data.pnlLosers;

  return (
    <>
      <h2 className="section-title" style={{ marginTop: 24 }}>
        Phoenix Most Active
      </h2>
      {error && (
        <div className="error-banner">Failed to load Phoenix data: {error}</div>
      )}
      <div className="note-banner">
        Based on the most recent{" "}
        {data ? formatNumber(data.tradeWindow) : "50,000"} taker fills
        {data?.windowStart
          ? ` (since ${new Date(data.windowStart).toLocaleString()}, ${relTime(data.windowStart)})`
          : ""}
        .
      </div>
      {data == null ? (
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
                <th>Fees Paid</th>
              </tr>
            </thead>
            <tbody>
              {data.activeTakers.map((r, i) => (
                <tr key={r.pubkey}>
                  <td className="rank">{i + 1}</td>
                  <td>
                    <WalletCell pubkey={r.pubkey} tags={phoenixTags(r)} />
                  </td>
                  <td>{formatNumber(r.trades)}</td>
                  <td>{formatUsd(r.volumeUsd)}</td>
                  <td>{formatUsd(r.feesUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="chart-grid" style={{ marginTop: 24 }}>
        <div>
          <h2 className="section-title">Phoenix Largest Open Positions</h2>
          <div className="note-banner">
            Live position snapshots valued at the latest mark price.
          </div>
          {data == null ? (
            <Loading />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th className="rank">#</th>
                    <th>Wallet</th>
                    <th>Market</th>
                    <th>Side</th>
                    <th>Size</th>
                    <th>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {data.largestPositions.map((r, i) => (
                    <tr key={`${r.pubkey}-${r.symbol}`}>
                      <td className="rank">{i + 1}</td>
                      <td>
                        <WalletCell pubkey={r.pubkey} />
                      </td>
                      <td>{r.symbol}-PERP</td>
                      <td className={r.side === "long" ? "pos" : "neg"}>
                        {r.side}
                      </td>
                      <td>
                        {formatNumber(r.baseSize)} {r.symbol}
                      </td>
                      <td>{formatUsd(r.usdValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div>
          <div className="chart-header" style={{ marginBottom: 14 }}>
            <h2 className="section-title" style={{ margin: 0 }}>
              Phoenix PnL Leaders
            </h2>
            <div className="range-toggle">
              {(["winners", "losers"] as const).map((t) => (
                <button
                  key={t}
                  className={pnlTab === t ? "active" : ""}
                  onClick={() => setPnlTab(t)}
                >
                  {t === "winners" ? "Winners" : "Losers"}
                </button>
              ))}
            </div>
          </div>
          <div className="note-banner">
            Lifetime realized PnL + funding
            {data?.pnlAsOf
              ? ` through ${data.pnlAsOf.slice(0, 10)} (rollup currently stale)`
              : ""}
            .
          </div>
          {pnlRows == null ? (
            <Loading />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th className="rank">#</th>
                    <th>Wallet</th>
                    <th>Realized PnL</th>
                    <th>Fees Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {pnlRows.map((r, i) => (
                    <tr key={r.pubkey}>
                      <td className="rank">{i + 1}</td>
                      <td>
                        <WalletCell pubkey={r.pubkey} />
                      </td>
                      <td className={r.pnlUsd >= 0 ? "pos" : "neg"}>
                        {r.pnlUsd >= 0 ? "+" : "−"}
                        {formatUsd(Math.abs(r.pnlUsd))}
                      </td>
                      <td>{formatUsd(r.feesUsd)}</td>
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
