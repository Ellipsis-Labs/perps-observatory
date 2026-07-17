"use client";

import { useMemo, useState } from "react";
import { formatNumber, formatPrice, formatUsd } from "@/lib/format";

export interface MarketRow {
  symbol: string;
  logoUri: string | null;
  color: string | null;
  price: number | null;
  oiUsd: number;
  vol24h: number;
  trades24h: number;
  change24h: number | null;
}

type SortKey = keyof Pick<
  MarketRow,
  "symbol" | "price" | "change24h" | "vol24h" | "trades24h" | "oiUsd"
>;

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "symbol", label: "Market" },
  { key: "price", label: "Price" },
  { key: "change24h", label: "24h Change" },
  { key: "vol24h", label: "24h Volume" },
  { key: "trades24h", label: "24h Trades" },
  { key: "oiUsd", label: "Open Interest" },
];

export default function MarketsTable({
  markets,
}: {
  markets: MarketRow[] | null;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("vol24h");
  const [sortDesc, setSortDesc] = useState(true);

  const sorted = useMemo(() => {
    if (!markets) return null;
    const rows = [...markets];
    rows.sort((a, b) => {
      let cmp: number;
      if (sortKey === "symbol") {
        cmp = a.symbol.localeCompare(b.symbol);
      } else {
        // Sort null changes last regardless of direction
        const av = a[sortKey];
        const bv = b[sortKey];
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        cmp = av - bv;
      }
      return sortDesc ? -cmp : cmp;
    });
    return rows;
  }, [markets, sortKey, sortDesc]);

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDesc((d) => !d);
    } else {
      setSortKey(key);
      setSortDesc(key !== "symbol");
    }
  }

  if (!sorted) {
    return (
      <div className="table-wrap">
        <div className="chart-loading">Loading…</div>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th className="rank">#</th>
            {COLUMNS.map((c) => (
              <th
                key={c.key}
                className={`sortable${c.key === sortKey ? " sorted" : ""}`}
                onClick={() => handleSort(c.key)}
              >
                {c.label}
                <span className="sort-arrow">
                  {c.key === sortKey ? (sortDesc ? "▼" : "▲") : ""}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((m, i) => (
            <tr key={m.symbol}>
              <td className="rank">{i + 1}</td>
              <td>
                <div className="market-cell">
                  {m.logoUri ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.logoUri} alt="" loading="lazy" />
                  ) : (
                    <div
                      className="fallback-logo"
                      style={m.color ? { background: m.color } : undefined}
                    >
                      {m.symbol.slice(0, 3)}
                    </div>
                  )}
                  <div className="name">{m.symbol}-PERP</div>
                </div>
              </td>
              <td>{formatPrice(m.price ?? NaN)}</td>
              <td
                className={
                  m.change24h == null ? "" : m.change24h >= 0 ? "pos" : "neg"
                }
              >
                {m.change24h == null
                  ? "-"
                  : `${m.change24h >= 0 ? "+" : ""}${m.change24h.toFixed(2)}%`}
              </td>
              <td>{formatUsd(m.vol24h)}</td>
              <td>{formatNumber(m.trades24h)}</td>
              <td>{formatUsd(m.oiUsd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
