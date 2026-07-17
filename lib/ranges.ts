export type Range = "24h" | "7d" | "30d" | "all";

export function parseRange(value: string | null): Range {
  if (value === "24h" || value === "7d" || value === "30d" || value === "all") {
    return value;
  }
  return "7d";
}
