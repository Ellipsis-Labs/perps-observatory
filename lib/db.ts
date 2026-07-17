import { Pool } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var _pgPoolPhoenix: Pool | undefined;
  // eslint-disable-next-line no-var
  var _pgPoolJupiter: Pool | undefined;
}

export function getPhoenixPool(): Pool {
  if (!global._pgPoolPhoenix) {
    global._pgPoolPhoenix = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 3,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: { rejectUnauthorized: false },
      // Note: RDS Proxy does not support the statement_timeout startup option.
      query_timeout: 25_000,
    });
  }
  return global._pgPoolPhoenix;
}

export function getJupiterPool(): Pool {
  if (!global._pgPoolJupiter) {
    global._pgPoolJupiter = new Pool({
      connectionString: process.env.JUPITER_DATABASE_URL,
      max: 3,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: { rejectUnauthorized: false },
      // Direct Aurora reader endpoint (not RDS Proxy), so statement_timeout
      // works. The client-side query_timeout alone leaves zombie queries
      // running server-side, which stack up and saturate the replica.
      // Server-side timeout is the real enforcer; the gap-corrected OI series
      // query raises it to 280s on its own connection (see jupiterCache.ts).
      options: "-c statement_timeout=105000",
      // Client-side backstop only; must exceed the 280s heavy-query override.
      query_timeout: 300_000,
    });
  }
  return global._pgPoolJupiter;
}
