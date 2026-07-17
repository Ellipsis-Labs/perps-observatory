export interface JupiterMarket {
  symbol: string;
  color: string;
}

export const JUPITER_MINTS: Record<string, JupiterMarket> = {
  So11111111111111111111111111111111111111112: { symbol: "SOL", color: "#9945FF" },
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh": { symbol: "WBTC", color: "#F7931A" },
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs": { symbol: "WETH", color: "#627EEA" },
};

// Executed fills that move position size. Uses action_type IN (...) — not
// action_family — so the (action_type, block_time) index can be used.
export const FILL_TYPES =
  "('open','increase','close','decrease','full_liquidation')";

// USD *_raw columns are 1e6-scaled.
export const USD_SCALE = 1e6;

// Volume contributed by a fill. full_liquidation rows have NULL
// size_usd_delta_raw but carry the liquidated size in position_size_usd_raw.
export const VOLUME_EXPR =
  "coalesce(size_usd_delta_raw, position_size_usd_raw)";

// Signed OI delta for a fill (magnitudes are unsigned in the DB).
export const OI_DELTA_EXPR = `CASE
  WHEN action_type IN ('open','increase') THEN size_usd_delta_raw
  WHEN action_type = 'full_liquidation' THEN -position_size_usd_raw
  ELSE -size_usd_delta_raw
END`;
