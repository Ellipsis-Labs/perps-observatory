import type { Metadata } from "next";
import PhoenixDashboard from "@/components/phoenix/PhoenixDashboard";

export const metadata: Metadata = {
  title: "Phoenix Stats",
};

export default function PhoenixPage() {
  return <PhoenixDashboard />;
}
