import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
// Separate, lazy pool for request-duration classroom locks. Never reserve the
// main query pool while waiting on another query from that same pool.
export const demoCoordinationPool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 4,
  connectionTimeoutMillis: 5_000,
});
import { AsyncLocalStorage } from "node:async_hooks";
const primary = drizzle(pool, { schema });
const scoped = new AsyncLocalStorage<typeof primary>();
export const db =
  process.env.TT_PORTFOLIO !== "true"
    ? primary
    : new Proxy(primary, {
        get(_target, prop) {
          const current = scoped.getStore();
          if (!current) throw new Error("No visitor session");
          const v = Reflect.get(current, prop);
          return typeof v === "function" ? v.bind(current) : v;
        },
      });

export async function visitorDatabase(onError: () => void) {
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  });
  client.on("error", onError);
  try {
    await client.connect();
    await client.query("SET search_path TO pg_temp,pg_catalog");
    await client.query(temporaryTables);
    const connection = drizzle(client, { schema });
    return {
      run: <T>(fn: () => T) =>
        scoped.run(connection as unknown as typeof primary, fn),
      close: () => client.end().catch(() => {}),
    };
  } catch (error) {
    await client.end().catch(() => {});
    throw error;
  }
}
import { temporaryTables } from "./temporary";

export * from "./schema";
