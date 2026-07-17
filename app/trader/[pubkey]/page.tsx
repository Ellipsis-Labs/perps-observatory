import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TraderView from "@/components/trader/TraderView";

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const metadata: Metadata = {
  title: "Trader Profile",
};

export default function TraderPage({
  params,
}: {
  params: { pubkey: string };
}) {
  if (!PUBKEY_RE.test(params.pubkey)) notFound();
  return <TraderView pubkey={params.pubkey} />;
}
