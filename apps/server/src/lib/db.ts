import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

import { getConfig } from "./config";

let pool: Pool | null = null;

export interface QueryExecutor {
  query<T extends QueryResultRow>(text: string, params?: readonly unknown[]): Promise<QueryResult<T>>;
}

export function getDb(): Pool {
  if (!pool) {
    const config = getConfig();

    pool = new Pool({
      connectionString: config.databaseUrl,
      max: config.dbPoolMax,
      idleTimeoutMillis: config.dbPoolIdleTimeoutMs,
      ssl: config.dbSslEnabled ? { rejectUnauthorized: config.dbSslRejectUnauthorized } : undefined,
    });
  }

  return pool;
}

export async function query<T extends QueryResultRow>(
  text: string,
  params?: readonly unknown[],
  executor: QueryExecutor = getDb(),
) {
  return executor.query<T>(text, params);
}

export async function withTransaction<T>(callback: (client: PoolClient) => Promise<T>) {
  const client = await getDb().connect();

  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
