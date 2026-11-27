import { Pool } from "pg";

// One pool per server process. Nothing connects until the first query, so the
// build and a server without DATABASE_URL never touch a database.

type State = { pool: Pool | null; schema: Promise<void> | null };

const globalState = globalThis as typeof globalThis & { __jfStats?: State };
const state: State = (globalState.__jfStats ??= { pool: null, schema: null });

export function databaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

function pool(): Pool {
  if (!state.pool) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL?.trim(),
      max: 4,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      statement_timeout: 5_000,
      application_name: "jobfuture-stats"
    });
    // An idle client losing its connection must not crash the process.
    pool.on("error", (error) => console.error("[stats] Idle database client failed:", error.message));
    state.pool = pool;
  }
  return state.pool;
}

const schemaSql = `
  CREATE TABLE IF NOT EXISTS stats_pageviews (
    id            bigserial   PRIMARY KEY,
    ts            timestamptz NOT NULL DEFAULT now(),
    path          text        NOT NULL,
    referrer_host text        NOT NULL DEFAULT '',
    device        text        NOT NULL,
    visitor       text        NOT NULL
  );
  CREATE INDEX IF NOT EXISTS stats_pageviews_ts_idx ON stats_pageviews (ts);
  CREATE TABLE IF NOT EXISTS stats_salts (
    day  date PRIMARY KEY,
    salt text NOT NULL
  );
  CREATE TABLE IF NOT EXISTS stats_sessions (
    id      text        PRIMARY KEY,
    expires timestamptz NOT NULL
  );
`;

/** Creates the tables on first use, once per process. */
function ensureSchema(): Promise<void> {
  if (!state.schema) {
    state.schema = (async () => {
      const client = await pool().connect();
      try {
        await client.query("BEGIN");
        // Two processes starting at once must not race on CREATE TABLE.
        await client.query("SELECT pg_advisory_xact_lock(hashtext('jobfuture_stats_schema'))");
        await client.query(schemaSql);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    })().catch((error) => {
      // Try again on the next request rather than staying broken.
      state.schema = null;
      throw error;
    });
  }
  return state.schema;
}

export async function query<Row extends Record<string, unknown>>(
  text: string,
  values: unknown[] = []
): Promise<Row[]> {
  await ensureSchema();
  const result = await pool().query<Row>(text, values);
  return result.rows;
}
