"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TimezoneGuess } from "@/lib/traderProfile";

export default function HourHistogram({
  histogram,
  timezone,
}: {
  histogram: number[]; // combined 24 UTC buckets
  timezone: TimezoneGuess | null;
}) {
  const data = histogram.map((count, hour) => ({ hour, count }));

  // Sleep window may wrap midnight; split into up to two reference areas.
  const areas: { x1: number; x2: number }[] = [];
  if (timezone) {
    const { sleepStartUtc: s, sleepEndUtc: e } = timezone;
    if (s < e) areas.push({ x1: s, x2: e });
    else {
      areas.push({ x1: s, x2: 24 });
      areas.push({ x1: 0, x2: e });
    }
  }

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h2>Activity by Hour (UTC)</h2>
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
          <CartesianGrid stroke="#21262d" vertical={false} />
          <XAxis
            dataKey="hour"
            stroke="#8b949e"
            tick={{ fontSize: 11 }}
            tickFormatter={(h) => `${h}:00`}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="#8b949e"
            tick={{ fontSize: 11 }}
            width={44}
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
            labelFormatter={(h) => `${h}:00–${h}:59 UTC`}
            formatter={(v) => [String(v), "trades"]}
          />
          {areas.map((a, i) => (
            <ReferenceArea
              key={i}
              x1={a.x1 - 0.5}
              x2={a.x2 - 0.5}
              fill="#3b82f6"
              fillOpacity={0.08}
              strokeOpacity={0}
            />
          ))}
          <Bar dataKey="count" fill="#8b5cf6" radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
      {timezone && (
        <div className="chart-note">
          Shaded region: inferred sleep window ({timezone.sleepStartUtc}:00–
          {timezone.sleepEndUtc}:00 UTC), {timezone.confidence} confidence.
        </div>
      )}
    </div>
  );
}
