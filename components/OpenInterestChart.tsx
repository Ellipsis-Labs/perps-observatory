"use client";

import { useEffect, useId, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import RangeToggle from "./RangeToggle";
import type { Range } from "@/lib/ranges";
import { formatBucketLabel, formatUsd } from "@/lib/format";

interface Point {
  t: string;
  oi: number;
}

interface Props {
  endpoint?: string;
  title?: string;
  color?: string;
  note?: string;
}

export default function OpenInterestChart({
  endpoint = "/api/phoenix/open-interest",
  title = "Exchange Open Interest",
  color = "#ff6b35",
  note,
}: Props) {
  const [range, setRange] = useState<Range>("7d");
  const [points, setPoints] = useState<Point[] | null>(null);
  const [loading, setLoading] = useState(true);
  const gradientId = useId();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`${endpoint}?range=${range}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) {
          setPoints(d.points);
          setLoading(false);
        }
      })
      .catch(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [range, endpoint]);

  const hourly = range === "24h" || range === "7d";

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h2>{title}</h2>
        <RangeToggle value={range} onChange={setRange} />
      </div>
      {loading || !points ? (
        <div className="chart-loading">Loading…</div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={points} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.35} />
                <stop offset="100%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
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
              formatter={(value) => [formatUsd(Number(value), false), "Open Interest"]}
            />
            <Area
              type="monotone"
              dataKey="oi"
              stroke={color}
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
      {note && <div className="chart-note">{note}</div>}
    </div>
  );
}
