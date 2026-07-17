"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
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
  vol: number;
  trades: number;
}

interface Props {
  endpoint?: string;
  title?: string;
  note?: string;
}

export default function VolumeChart({
  endpoint = "/api/phoenix/volume",
  title = "Exchange Trade Volume",
  note,
}: Props) {
  const [range, setRange] = useState<Range>("7d");
  const [points, setPoints] = useState<Point[] | null>(null);
  const [loading, setLoading] = useState(true);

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

  const data = useMemo(() => {
    if (!points) return null;
    let running = 0;
    return points.map((p) => {
      running += p.vol;
      return { ...p, cumVol: running };
    });
  }, [points]);

  const hourly = range === "24h" || range === "7d";

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h2>{title}</h2>
        <RangeToggle value={range} onChange={setRange} />
      </div>
      {loading || !data ? (
        <div className="chart-loading">Loading…</div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart
            data={data}
            margin={{ top: 4, right: 4, left: 4, bottom: 0 }}
          >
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
              yAxisId="vol"
              tickFormatter={(v) => formatUsd(v)}
              stroke="#8b949e"
              tick={{ fontSize: 11 }}
              width={58}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              yAxisId="cum"
              orientation="right"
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
                name === "vol" ? "Volume" : "Cumulative Volume",
              ]}
            />
            <Legend
              wrapperStyle={{ fontSize: 12 }}
              formatter={(name) =>
                name === "vol" ? "Volume" : "Cumulative Volume"
              }
            />
            <Bar yAxisId="vol" dataKey="vol" fill="#58a6ff" radius={[2, 2, 0, 0]} />
            <Line
              yAxisId="cum"
              type="monotone"
              dataKey="cumVol"
              stroke="#ff6b35"
              strokeWidth={2}
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      )}
      {note && <div className="chart-note">{note}</div>}
    </div>
  );
}
