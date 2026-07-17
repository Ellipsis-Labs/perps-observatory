"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
  phoenix: number;
  jupiter: number;
}

const NAMES: Record<string, string> = { phoenix: "Phoenix", jupiter: "Jupiter" };

export default function ComparisonVolumeChart() {
  const [range, setRange] = useState<Range>("7d");
  const [points, setPoints] = useState<Point[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch(`/api/phoenix/volume?range=${range}`).then((r) => r.json()),
      fetch(`/api/jupiter/volume?range=${range}`).then((r) => r.json()),
    ])
      .then(([p, j]) => {
        if (cancelled) return;
        const merged = new Map<string, Point>();
        for (const pt of p.points ?? []) {
          merged.set(pt.t, { t: pt.t, phoenix: pt.vol, jupiter: 0 });
        }
        for (const pt of j.points ?? []) {
          const cur = merged.get(pt.t);
          if (cur) cur.jupiter = pt.vol;
          else merged.set(pt.t, { t: pt.t, phoenix: 0, jupiter: pt.vol });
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
        <h2>Trade Volume by Exchange</h2>
        <RangeToggle value={range} onChange={setRange} />
      </div>
      {loading || !points ? (
        <div className="chart-loading">Loading…</div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={points} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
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
            />
            <Tooltip
              cursor={{ fill: "rgba(255,255,255,0.04)" }}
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
            <Bar dataKey="phoenix" fill="#ff6b35" radius={[2, 2, 0, 0]} />
            <Bar dataKey="jupiter" fill="#3ddc97" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
