"use client";

import type { Classification } from "@/lib/traderProfile";
import { formatUsd } from "@/lib/format";

function Badge({
  kind,
  title,
  children,
}: {
  kind?: "accent" | "green" | "red";
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <span className={`badge${kind ? ` badge-${kind}` : ""}`} title={title}>
      {children}
    </span>
  );
}

const TIER_LABELS: Record<string, string> = {
  shrimp: "🦐 Shrimp (<$100)",
  fish: "🐟 Fish ($100–1K)",
  dolphin: "🐬 Dolphin ($1K–10K)",
  shark: "🦈 Shark ($10K–100K)",
  whale: "🐋 Whale (≥$100K)",
};

export default function ProfileBadges({ c }: { c: Classification }) {
  const botKind =
    c.bot.verdict === "bot" ? "red" : c.bot.verdict === "human" ? "green" : undefined;
  const botLabel =
    c.bot.verdict === "bot"
      ? "Bot"
      : c.bot.verdict === "human"
        ? "Human"
        : "Bot? Unclear";

  return (
    <div>
      <div className="badge-row">
        <Badge kind={botKind} title={c.bot.evidence.join("\n")}>
          {botLabel}
        </Badge>
        <Badge kind="accent" title={c.profile.evidence.join("\n")}>
          {c.profile.label}
        </Badge>
        <Badge
          title={`Median trade size ${formatUsd(c.sizeTier.medianTradeUsd)}`}
        >
          {TIER_LABELS[c.sizeTier.tier]}
        </Badge>
        {c.timezone && (
          <Badge
            title={`Inferred from low-activity (sleep) window ${c.timezone.sleepStartUtc}:00–${c.timezone.sleepEndUtc}:00 UTC (${c.timezone.confidence} confidence)`}
          >
            🌍 UTC{c.timezone.utcOffset >= 0 ? "+" : ""}
            {c.timezone.utcOffset} · {c.timezone.label}
          </Badge>
        )}
        {c.wash.fired > 0 && (
          <Badge kind="red" title={c.wash.evidence.join("\n")}>
            Wash signals {c.wash.fired}/{c.wash.total}
          </Badge>
        )}
      </div>
      {(c.bot.evidence.length > 0 ||
        c.profile.evidence.length > 0 ||
        c.wash.evidence.length > 0) && (
        <details className="evidence">
          <summary>Why this classification?</summary>
          <ul>
            {c.bot.evidence.map((e) => (
              <li key={e}>{e}</li>
            ))}
            {c.profile.evidence
              .filter((e) => !c.wash.evidence.includes(e))
              .map((e) => (
                <li key={e}>{e}</li>
              ))}
            {c.wash.evidence.map((e) => (
              <li key={e}>{e}</li>
            ))}
            {c.wash.fired > 0 &&
              c.wash.notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
