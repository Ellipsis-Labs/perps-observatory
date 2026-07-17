"use client";

import { useEffect, useState } from "react";
import JupiterSection, { JupiterDiscover } from "./JupiterSection";
import PhoenixSection, { PhoenixDiscover } from "./PhoenixSection";

export type DiscoverRange = "24h" | "7d";

export default function DiscoverView() {
  const [range, setRange] = useState<DiscoverRange>("24h");
  const [jup, setJup] = useState<JupiterDiscover | null>(null);
  const [jupLoading, setJupLoading] = useState(true);
  const [jupError, setJupError] = useState<string | null>(null);
  const [phx, setPhx] = useState<PhoenixDiscover | null>(null);
  const [phxError, setPhxError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setJupLoading(true);
    setJupError(null);
    fetch(`/api/discover/jupiter?range=${range}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (!cancelled) {
          setJup(d);
          setJupLoading(false);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setJupError(String(e));
          setJupLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/discover/phoenix")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => !cancelled && setPhx(d))
      .catch((e) => !cancelled && setPhxError(String(e)));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="container">
      <div className="header">
        <div>
          <h1>Discover</h1>
          <div className="subtitle">
            Interesting wallets surfaced from live Jupiter and Phoenix perps
            activity — click any wallet for its full trader profile.
          </div>
        </div>
      </div>

      <JupiterSection
        data={jup}
        loading={jupLoading}
        error={jupError}
        range={range}
        onRange={setRange}
      />
      <PhoenixSection data={phx} error={phxError} />

      <div className="footer">
        Tags are cheap heuristics derived from each leaderboard window; open a
        trader profile for full bot/human, timezone and style classification.
      </div>
    </div>
  );
}
