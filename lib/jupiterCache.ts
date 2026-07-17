import { unstable_cache } from "next/cache";
import { getJupiterPool } from "./db";
import { FILL_TYPES, OI_DELTA_EXPR, USD_SCALE, VOLUME_EXPR } from "./jupiter";

export interface DailyVolumePoint {
  t: string;
  vol: number;
  trades: number;
}

export interface OiSeriesDay {
  t: string;
  netDelta: number;
  perMint: Record<string, number>;
}

export interface OiSeries {
  days: OiSeriesDay[];
  perMint: Record<string, { oiUsd: number; openPositions: number }>;
  totalOiUsd: number;
  openPositions: number;
  asOf: string;
}

export interface CurrentOi {
  perMint: Record<string, { oiUsd: number; openPositions: number }>;
  totalOiUsd: number;
  openPositions: number;
  asOf: string;
}

// unstable_cache dedupes within one request, but separate route invocations
// (stats + open-interest + markets loading in parallel) each trigger their own
// copy of these heavy scans, which saturates the read replica and blows the
// client query_timeout. Share a single in-flight promise per key instead.
declare global {
  // eslint-disable-next-line no-var
  var _jupInflight: Map<string, Promise<unknown>> | undefined;
}

function dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const map = (global._jupInflight ??= new Map());
  const existing = map.get(key);
  if (existing) return existing as Promise<T>;
  const p = fn().finally(() => map.delete(key));
  map.set(key, p);
  return p;
}

// Full-history daily volume (~31s uncached).
export const getJupiterDailyVolume = unstable_cache(
  (): Promise<DailyVolumePoint[]> => dedupe("daily-volume", async () => {
    const { rows } = await getJupiterPool().query(
      `SELECT date_trunc('day', block_time) AS bucket,
              sum(${VOLUME_EXPR})::float8 / ${USD_SCALE} AS vol,
              count(*)::int AS trades
       FROM jupiter.actions
       WHERE action_type IN ${FILL_TYPES}
       GROUP BY 1 ORDER BY 1`
    );
    return rows.map((r) => ({
      t: r.bucket.toISOString(),
      vol: Number(r.vol),
      trades: r.trades,
    }));
  }),
  ["jup-daily-volume"],
  { revalidate: 3600 }
);

// Exact gap-corrected OI reconstruction (~3.5 min uncached, cached 6h).
//
// The event log has gaps: some closes/liquidations never appear, and a later
// 'open' on the same position_key resets its state. Naively summing signed
// size deltas therefore drifts badly (+75% observed: $1.36B vs the true
// $162M). position_size_usd_raw (zeroed for full_liquidation, which reports
// the liquidated size instead of the resulting 0) is authoritative per-event
// state, so per-position lag differences telescope to the exact latest state
// no matter what's missing in between. Grouping those differences by
// (mint, day) yields the exact daily net-delta series AND exact current OI /
// open-position counts from a single scan.
const OI_SERIES_SQL = `
WITH ev AS (
  SELECT details_jsonb->>'positionMint' AS mint,
         date_trunc('day', block_time) AS bucket,
         CASE WHEN action_type = 'full_liquidation' THEN 0::numeric
              ELSE position_size_usd_raw END AS adj,
         position_key, slot, semantic_ordinal
  FROM jupiter.actions
  WHERE action_type IN ${FILL_TYPES}
),
d AS (
  SELECT mint, bucket,
         adj - coalesce(lag(adj) OVER w, 0) AS sz_d,
         (adj > 0)::int - (coalesce(lag(adj) OVER w, 0) > 0)::int AS cnt_d
  FROM ev
  WINDOW w AS (PARTITION BY position_key ORDER BY slot, semantic_ordinal)
)
SELECT mint, bucket,
       sum(sz_d)::float8 / ${USD_SCALE} AS net_delta_usd,
       sum(cnt_d)::int AS net_pos_delta
FROM d GROUP BY 1, 2 ORDER BY 2, 1`;

export const getJupiterOiSeries = unstable_cache(
  (): Promise<OiSeries> => dedupe("oi-series", async () => {
    // Captured before the query so the live correction window (block_time >=
    // asOf) lines up with the query's MVCC snapshot.
    const asOf = new Date().toISOString();
    const client = await getJupiterPool().connect();
    let rows: {
      mint: string | null;
      bucket: Date;
      net_delta_usd: number;
      net_pos_delta: number;
    }[];
    try {
      // Override the pool's 105s server-side timeout for this connection only.
      await client.query("SET statement_timeout = '280s'");
      ({ rows } = await client.query(OI_SERIES_SQL));
      await client.query("SET statement_timeout = '105s'");
    } finally {
      client.release();
    }

    const dayMap = new Map<string, OiSeriesDay>();
    const perMint: OiSeries["perMint"] = {};
    for (const r of rows) {
      if (!r.mint) continue;
      const t = r.bucket.toISOString();
      let day = dayMap.get(t);
      if (!day) {
        day = { t, netDelta: 0, perMint: {} };
        dayMap.set(t, day);
      }
      const delta = Number(r.net_delta_usd);
      day.netDelta += delta;
      day.perMint[r.mint] = (day.perMint[r.mint] ?? 0) + delta;
      const pm = (perMint[r.mint] ??= { oiUsd: 0, openPositions: 0 });
      pm.oiUsd += delta;
      pm.openPositions += r.net_pos_delta;
    }
    const days = Array.from(dayMap.values()).sort((a, b) =>
      a.t.localeCompare(b.t)
    );
    let totalOiUsd = 0;
    let openPositions = 0;
    for (const pm of Object.values(perMint)) {
      totalOiUsd += pm.oiUsd;
      openPositions += pm.openPositions;
    }
    return { days, perMint, totalOiUsd, openPositions, asOf };
  }),
  ["jup-oi-series"],
  { revalidate: 21_600 }
);

// Current OI = cached exact series + a cheap naive correction for events since
// the series was computed. The naive delta expr drifts over long horizons
// (event-log gaps) but is fine over a few hours between refreshes.
export async function getJupiterCurrentOi(): Promise<CurrentOi> {
  const series = await getJupiterOiSeries();
  const { rows } = await getJupiterPool().query(
    `SELECT details_jsonb->>'positionMint' AS mint,
            coalesce(sum(${OI_DELTA_EXPR}), 0)::float8 / ${USD_SCALE} AS delta_usd,
            coalesce(sum(CASE WHEN action_type = 'open' THEN 1
                              WHEN action_type = 'full_liquidation' OR is_full_close THEN -1
                              ELSE 0 END), 0)::int AS pos_delta
     FROM jupiter.actions
     WHERE action_type IN ${FILL_TYPES}
       AND block_time >= $1
     GROUP BY 1`,
    [series.asOf]
  );

  const perMint: CurrentOi["perMint"] = {};
  for (const [mint, pm] of Object.entries(series.perMint)) {
    perMint[mint] = { ...pm };
  }
  for (const r of rows) {
    if (!r.mint) continue;
    const pm = (perMint[r.mint] ??= { oiUsd: 0, openPositions: 0 });
    pm.oiUsd += Number(r.delta_usd);
    pm.openPositions += r.pos_delta;
  }
  let totalOiUsd = 0;
  let openPositions = 0;
  for (const pm of Object.values(perMint)) {
    totalOiUsd += pm.oiUsd;
    openPositions += pm.openPositions;
  }
  return { perMint, totalOiUsd, openPositions, asOf: new Date().toISOString() };
}
