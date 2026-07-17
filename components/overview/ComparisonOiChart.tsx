"use client";

import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import RangeToggle from "../RangeToggle";
import type { Range } from "@/lib/ranges";
import { formatBucketLabel, formatUsd } from "@/lib/format";

interface Point {
  t: string;
  phoenix: number | null;
  jupiter: number | null;
}

const NAMES: Record<string, string> = { phoenix: "Phoenix", jupiter: "Jupiter" };

export default function ComparisonOiChart() {
  const [range, setRange] = useState<Range>("7d");
  const [points, setPoints] = useState<Point[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch(`/api/phoenix/open-interest?range=${range}`).then((r) => r.json()),
      fetch(`/api/jupiter/open-interest?range=${range}`).then((r) => r.json()),
    ])
      .then(([p, j]) => {
        if (cancelled) return;
        const merged = new Map<string, Point>();
        for (const pt of p.points ?? []) {
          merged.set(pt.t, { t: pt.t, phoenix: pt.oi, jupiter: null });
        }
        for (const pt of j.points ?? []) {
          const cur = merged.get(pt.t);
          if (cur) cur.jupiter = pt.oi;
          else merged.set(pt.t, { t: pt.t, phoenix: null, jupiter: pt.oi });
        }
        setPoints(
          Array.from(merged.values()).sort((a, b) => a.t.localeCompare(b.t))
        );
        setLoading(false);
      })
      .catch(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [range]);

  const hourly = range === "24h" || range === "7d";

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h2>Open Interest by Exchange</h2>
        <RangeToggle value={range} onChange={setRange} />
      </div>
      {loading || !points ? (
        <div className="chart-loading">Loading…</div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={points} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
            <CartesianGrid stroke="#21262d" vertical={false} />
            <XAxis
              dataKey="t"
              tickFormatter={(t) => formatBucketLabel(t, hourly)}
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
              scale="log"
              domain={["auto", "auto"]}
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
              formatter={(value, name) => [
                formatUsd(Number(value), false),
                NAMES[String(name)] ?? String(name),
              ]}
            />
            <Legend
              wrapperStyle={{ fontSize: 12 }}
              formatter={(name) => NAMES[String(name)] ?? String(name)}
            />
            <Line
              type="monotone"
              dataKey="phoenix"
              stroke="#ff6b35"
              strokeWidth={2}
              dot={false}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="jupiter"
              stroke="#3ddc97"
              strokeWidth={2}
              dot={false}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>
      )}
      <div className="chart-note">
        Log scale. Jupiter OI is approximate — reconstructed from position
        events since 2025-11-21.
      </div>
    </div>
  );
}
