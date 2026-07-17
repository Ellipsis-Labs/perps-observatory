import type { Metadata } from "next";
import JupiterDashboard from "@/components/jupiter/JupiterDashboard";

export const metadata: Metadata = {
  title: "Jupiter Perps Stats",
};

export default function JupiterPage() {
  return <JupiterDashboard />;
}
