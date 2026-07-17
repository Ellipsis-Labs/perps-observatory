"use client";

import type { Range } from "@/lib/ranges";

const RANGES: Range[] = ["24h", "7d", "30d", "all"];

export default function RangeToggle({
  value,
  onChange,
}: {
  value: Range;
  onChange: (r: Range) => void;
}) {
  return (
    <div className="range-toggle">
      {RANGES.map((r) => (
        <button
          key={r}
          className={r === value ? "active" : ""}
          onClick={() => onChange(r)}
        >
          {r === "all" ? "All" : r}
        </button>
      ))}
    </div>
  );
}
