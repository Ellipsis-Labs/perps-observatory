"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBucketLabel, formatUsd } from "@/lib/format";

export interface PnlDailyPoint {
  t: string;
  realizedPnl: number;
  funding: number;
  fees: number;
}

export default function PnlChart({
  pnlDaily,
  pnlAsOf,
}: {
  pnlDaily: PnlDailyPoint[];
  pnlAsOf: string | null;
}) {
  let cum = 0;
  const data = pnlDaily.map((d) => {
    cum += d.realizedPnl + d.funding;
    return { t: d.t, cum };
  });

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h2>Phoenix Cumulative PnL</h2>
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
          <CartesianGrid stroke="#21262d" vertical={false} />
          <XAxis
            dataKey="t"
            tickFormatter={(t) => formatBucketLabel(t, false)}
            stroke="#8b949e"
            tick={{ fontSize: 11 }}
            minTickGap={48}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tickFormatter={(v) => formatUsd(v)}
            stroke="#8b949e"
            tick={{ fontSize: 11 }}
            width={58}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={{
              background: "#161b22",
              border: "1px solid #21262d",
              borderRadius: 8,
              color: "#e6edf3",
              fontSize: 12,
            }}
            labelFormatter={(t) => new Date(t as string).toUTCString()}
            formatter={(v) => [formatUsd(Number(v), false), "cumulative PnL"]}
          />
          <Line
            type="monotone"
            dataKey="cum"
            stroke="#ff6b35"
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
      {pnlAsOf && (
        <div className="chart-note">
          Realized PnL + funding from daily rollups — data through{" "}
          {new Date(pnlAsOf).toISOString().slice(0, 10)} (rollup table is
          stale).
        </div>
      )}
    </div>
  );
}
