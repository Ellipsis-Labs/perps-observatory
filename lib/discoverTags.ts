export interface WalletTag {
  label: string;
  kind?: "accent" | "green" | "red";
  title: string;
}

export interface JupiterLeaderRow {
  owner: string;
  trades: number;
  volumeUsd: number;
  pnlUsd: number;
  liquidations: number;
  maxFillUsd: number;
}

export interface PhoenixActiveRow {
  pubkey: string;
  trades: number;
  volumeUsd: number;
  feesUsd: number;
}

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);

// Cheap heuristics derived from a single leaderboard row. Full classification
// (bot/human, timezone, profile) lives on the trader page.
export function jupiterTags(r: JupiterLeaderRow, rangeDays: number): WalletTag[] {
  const tags: WalletTag[] = [];
  const tradesPerDay = r.trades / rangeDays;
  if (tradesPerDay > 500) {
    tags.push({
      label: "bot?",
      kind: "accent",
      title: `${Math.round(tradesPerDay).toLocaleString()} fills/day — likely automated`,
    });
  }
  if (r.volumeUsd > 1_000_000 && Math.abs(r.pnlUsd) / r.volumeUsd < 0.001) {
    tags.push({
      label: "wash?",
      kind: "red",
      title: `|PnL| is ${((Math.abs(r.pnlUsd) / r.volumeUsd) * 100).toFixed(3)}% of ${fmt(r.volumeUsd)} volume — churn with no edge`,
    });
  }
  if (r.liquidations >= 3) {
    tags.push({
      label: `liq ×${r.liquidations}`,
      kind: "red",
      title: `Liquidated ${r.liquidations} times in this window`,
    });
  }
  if (r.pnlUsd >= 25_000) {
    tags.push({
      label: "printing",
      kind: "green",
      title: `Realized ${fmt(r.pnlUsd)} in this window`,
    });
  } else if (r.pnlUsd <= -25_000) {
    tags.push({
      label: "rekt",
      kind: "red",
      title: `Realized ${fmt(r.pnlUsd)} in this window`,
    });
  }
  if (r.volumeUsd >= 10_000_000) {
    tags.push({
      label: "whale",
      title: `${fmt(r.volumeUsd)} traded in this window`,
    });
  }
  return tags.slice(0, 2);
}

export function phoenixTags(r: PhoenixActiveRow): WalletTag[] {
  const tags: WalletTag[] = [];
  if (r.trades >= 5_000) {
    tags.push({
      label: "bot?",
      kind: "accent",
      title: `${r.trades.toLocaleString()} taker fills in the sampled window — likely automated`,
    });
  }
  if (r.volumeUsd >= 5_000_000) {
    tags.push({
      label: "whale",
      title: `${fmt(r.volumeUsd)} taker volume in the sampled window`,
    });
  }
  return tags.slice(0, 2);
}
