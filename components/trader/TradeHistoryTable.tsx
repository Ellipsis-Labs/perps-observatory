"use client";

import { useState } from "react";
import { formatPrice, formatUsd } from "@/lib/format";

export interface PhoenixTrade {
  t: string;
  market: string;
  side: string;
  baseAmount: number;
  quoteAmount: number;
  price: number | null;
}

export interface JupiterTrade {
  t: string;
  market: string;
  side: string | null;
  action: string;
  sizeUsd: number;
  price: number | null;
  pnlUsd: number | null;
}

function ts(iso: string) {
  return new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

export default function TradeHistoryTable({
  phoenixTrades,
  jupiterTrades,
}: {
  phoenixTrades: PhoenixTrade[] | null;
  jupiterTrades: JupiterTrade[] | null;
}) {
  const tabs = [
    ...(phoenixTrades && phoenixTrades.length ? (["phoenix"] as const) : []),
    ...(jupiterTrades && jupiterTrades.length ? (["jupiter"] as const) : []),
  ];
  const [tab, setTab] = useState<string>(tabs[0] ?? "phoenix");
  const active = tabs.includes(tab as "phoenix" | "jupiter") ? tab : tabs[0];
  if (tabs.length === 0) return null;

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h2>Recent Trades</h2>
        {tabs.length > 1 && (
          <div className="range-toggle">
            {tabs.map((t) => (
              <button
                key={t}
                className={t === active ? "active" : ""}
                onClick={() => setTab(t)}
              >
                {t === "phoenix" ? "Phoenix" : "Jupiter"}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="table-wrap">
        {active === "phoenix" ? (
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Market</th>
                <th>Side</th>
                <th className="num">Size</th>
                <th className="num">Notional</th>
                <th className="num">Price</th>
              </tr>
            </thead>
            <tbody>
              {phoenixTrades!.map((r, i) => (
                <tr key={i}>
                  <td>{ts(r.t)}</td>
                  <td>{r.market}-PERP</td>
                  <td className={r.side === "buy" ? "pos" : "neg"}>
                    {r.side.toUpperCase()}
                  </td>
                  <td className="num">{r.baseAmount.toLocaleString()}</td>
                  <td className="num">{formatUsd(r.quoteAmount, false)}</td>
                  <td className="num">
                    {r.price !== null ? formatPrice(r.price) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Market</th>
                <th>Action</th>
                <th>Side</th>
                <th className="num">Size</th>
                <th className="num">Price</th>
                <th className="num">PnL</th>
              </tr>
            </thead>
            <tbody>
              {jupiterTrades!.map((r, i) => (
                <tr key={i}>
                  <td>{ts(r.t)}</td>
                  <td>{r.market}</td>
                  <td>{r.action.replace(/_/g, " ")}</td>
                  <td
                    className={
                      r.side === "long" ? "pos" : r.side === "short" ? "neg" : ""
                    }
                  >
                    {r.side?.toUpperCase() ?? "—"}
                  </td>
                  <td className="num">{formatUsd(r.sizeUsd, false)}</td>
                  <td className="num">
                    {r.price !== null ? formatPrice(r.price) : "—"}
                  </td>
                  <td
                    className={
                      r.pnlUsd == null ? "num" : r.pnlUsd >= 0 ? "num pos" : "num neg"
                    }
                  >
                    {r.pnlUsd != null ? formatUsd(r.pnlUsd, false) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
