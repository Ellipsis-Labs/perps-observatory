"use client";

import { useEffect, useMemo, useState } from "react";
import {
  classify,
  type TraderFeatures,
} from "@/lib/traderProfile";
import ProfileBadges from "./ProfileBadges";
import PlatformStatGrid from "./PlatformStatGrid";
import HourHistogram from "./HourHistogram";
import PnlChart, { type PnlDailyPoint } from "./PnlChart";
import TradeHistoryTable, {
  type JupiterTrade,
  type PhoenixTrade,
} from "./TradeHistoryTable";

interface PhoenixResponse {
  found: boolean;
  sample?: {
    sampleSize: number;
    sampleIsPartial: boolean;
    oldestSampledTrade: string | null;
  };
  features?: TraderFeatures;
  trades?: PhoenixTrade[];
  pnlDaily?: PnlDailyPoint[];
  pnlAsOf?: string | null;
}

interface JupiterResponse {
  found: boolean;
  sample?: {
    sampleSize: number;
    sampleIsPartial: boolean;
    oldestSampledTrade: string | null;
  };
  features?: TraderFeatures;
  openPositions?: number;
  trades?: JupiterTrade[];
}

type FetchState<T> = { status: "loading" } | { status: "error" } | {
  status: "done";
  data: T;
};

function useTraderFetch<T>(url: string): FetchState<T> {
  const [state, setState] = useState<FetchState<T>>({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => !cancelled && setState({ status: "done", data }))
      .catch(() => !cancelled && setState({ status: "error" }));
    return () => {
      cancelled = true;
    };
  }, [url]);
  return state;
}

function shortKey(pk: string) {
  return `${pk.slice(0, 4)}…${pk.slice(-4)}`;
}

export default function TraderView({ pubkey }: { pubkey: string }) {
  const phoenix = useTraderFetch<PhoenixResponse>(
    `/api/trader/${pubkey}/phoenix`
  );
  const jupiter = useTraderFetch<JupiterResponse>(
    `/api/trader/${pubkey}/jupiter`
  );
  const [copied, setCopied] = useState(false);

  const phoenixData =
    phoenix.status === "done" && phoenix.data.found ? phoenix.data : null;
  const jupiterData =
    jupiter.status === "done" && jupiter.data.found ? jupiter.data : null;

  const featureSets = useMemo(() => {
    const fs: TraderFeatures[] = [];
    if (phoenixData?.features) fs.push(phoenixData.features);
    if (jupiterData?.features) fs.push(jupiterData.features);
    return fs;
  }, [phoenixData, jupiterData]);

  const classification = useMemo(
    () => (featureSets.length ? classify(featureSets) : null),
    [featureSets]
  );

  const combinedHist = useMemo(() => {
    const h = new Array<number>(24).fill(0);
    for (const f of featureSets) f.hourHistogram.forEach((c, i) => (h[i] += c));
    return h;
  }, [featureSets]);

  const bothResolved = phoenix.status !== "loading" && jupiter.status !== "loading";
  const nothingFound =
    bothResolved &&
    !phoenixData &&
    !jupiterData &&
    phoenix.status !== "error" &&
    jupiter.status !== "error";

  return (
    <div className="container">
      <div className="header">
        <div>
          <h1 className="pubkey-header">
            Trader {shortKey(pubkey)}
            <button
              className="copy-btn"
              onClick={() => {
                navigator.clipboard.writeText(pubkey).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                });
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </h1>
          <div className="subtitle">{pubkey}</div>
        </div>
      </div>

      {classification ? (
        <ProfileBadges c={classification} />
      ) : !bothResolved ? (
        <div className="badge-row">
          <span className="badge skeleton">Analyzing…</span>
        </div>
      ) : null}

      {nothingFound && (
        <div className="note-banner">
          No trades found for this wallet on Phoenix or Jupiter.
        </div>
      )}
      {(phoenix.status === "error" || jupiter.status === "error") && (
        <div className="note-banner">
          {phoenix.status === "error" && "Phoenix lookup failed. "}
          {jupiter.status === "error" && "Jupiter lookup failed."}
        </div>
      )}

      <div className="platform-section">
        <h3 style={{ color: "#ff6b35" }}>Phoenix</h3>
        {phoenix.status === "loading" ? (
          <div className="chart-loading">Loading Phoenix history…</div>
        ) : !phoenixData ? (
          <div className="subtitle">
            {phoenix.status === "error"
              ? "Failed to load."
              : "No Phoenix trades for this wallet."}
          </div>
        ) : (
          <>
            <PlatformStatGrid features={phoenixData.features!} />
            {phoenixData.sample?.sampleIsPartial && (
              <div className="note-banner">
                Stats based on the most recent{" "}
                {phoenixData.sample.sampleSize.toLocaleString()} trades (since{" "}
                {phoenixData.sample.oldestSampledTrade?.slice(0, 10)}); this
                wallet has more history.
              </div>
            )}
          </>
        )}
      </div>

      <div className="platform-section">
        <h3 style={{ color: "#3ddc97" }}>Jupiter</h3>
        {jupiter.status === "loading" ? (
          <div className="chart-loading">Loading Jupiter history…</div>
        ) : !jupiterData ? (
          <div className="subtitle">
            {jupiter.status === "error"
              ? "Failed to load."
              : "No Jupiter perps activity for this wallet (indexed since 2025-11-21)."}
          </div>
        ) : (
          <>
            <PlatformStatGrid features={jupiterData.features!} />
            {jupiterData.sample?.sampleIsPartial && (
              <div className="note-banner">
                Stats based on the most recent{" "}
                {jupiterData.sample.sampleSize.toLocaleString()} events.
              </div>
            )}
          </>
        )}
      </div>

      {(phoenixData || jupiterData) && (
        <div className="chart-grid">
          <HourHistogram
            histogram={combinedHist}
            timezone={classification?.timezone ?? null}
          />
          {phoenixData?.pnlDaily && phoenixData.pnlDaily.length > 1 && (
            <PnlChart
              pnlDaily={phoenixData.pnlDaily}
              pnlAsOf={phoenixData.pnlAsOf ?? null}
            />
          )}
        </div>
      )}

      {(phoenixData || jupiterData) && (
        <TradeHistoryTable
          phoenixTrades={phoenixData?.trades ?? null}
          jupiterTrades={jupiterData?.trades ?? null}
        />
      )}
    </div>
  );
}
