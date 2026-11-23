import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";

import { getMeter, getTracer, recordException } from "@Callivio/telemetry/node";

import { rlsContextStatement, type RlsContext } from "./rls/context";
import { schema } from "./schema";
import { instrumentPool } from "./instrumentation";

export type Database = NodePgDatabase<typeof schema>;
export type DatabaseTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export type DatabaseRole =
  | "Callivio_migrator"
  | "Callivio_auth"
  | "Callivio_app"
  | "Callivio_worker"
  | "Callivio_dispatcher"
  | "Callivio_readonly"
  | "Callivio_finance_export";

export type DatabaseClient = {
  pool: Pool;
  db: Database;
  role: DatabaseRole;
};

const poolWaitHistogram = getMeter("Callivio-db").createHistogram("db.pool.wait_ms", {
  unit: "ms",
  description: "Time spent waiting for a PostgreSQL pool connection",
});
const queryDurationHistogram = getMeter("Callivio-db").createHistogram("db.query.duration_ms", {
  unit: "ms",
  description: "PostgreSQL query duration without bind values",
});
const transactionDurationHistogram = getMeter("Callivio-db").createHistogram("db.transaction.duration_ms", {
  unit: "ms",
  description: "PostgreSQL transaction duration",
});

function databaseUrl(source: Record<string, string | undefined> = process.env): string {
  const value = source.DATABASE_URL;
  if (!value) {
    throw new Error("DATABASE_URL is required for PostgreSQL access.");
  }
  return value;
}

// Resolves a role's connection string: an explicit `<ROLE>_DATABASE_URL` wins; otherwise, when
// `<ROLE>_PASSWORD` is set, reuse DATABASE_URL's host and database with that role's credentials.
// The migrator never derives: the migrate job holds every role password for `bootstrap`, but it must
// connect with DATABASE_URL as given (the superuser on fresh installs).
export function roleDatabaseUrl(role: DatabaseRole, source: Record<string, string | undefined> = process.env): string {
  const roleName = `Callivio_${(role.split("_")[1] ?? "").toUpperCase()}`;
  const explicit = source[`${roleName}_DATABASE_URL`] ?? source[`${role.toUpperCase()}_DATABASE_URL`];
  if (explicit) return explicit;
  const base = databaseUrl(source);
  const password = role === "Callivio_migrator" ? undefined : source[`${roleName}_PASSWORD`] ?? source[`${role.toUpperCase()}_PASSWORD`];
  if (!password) return base;
  const url = new URL(base);
  url.username = role;
  url.password = password;
  return url.toString();
}

function poolConfig(role: DatabaseRole, source: Record<string, string | undefined>): PoolConfig {
  return {
    connectionString: roleDatabaseUrl(role, source),
    application_name: `Callivio:${role}`,
    max: Number(source[`${role.toUpperCase()}_POOL_MAX`] ?? (role === "Callivio_dispatcher" ? 4 : 12)),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    keepAlive: true,
  };
}

export function createDatabaseClient(
  role: DatabaseRole,
  source: Record<string, string | undefined> = process.env,
): DatabaseClient {
  const pool = new Pool(poolConfig(role, source));
  instrumentPool(pool, role, { query: queryDurationHistogram, wait: poolWaitHistogram });
  pool.on("error", (error) => {
    recordException(error, { service: "database", operation: "pool_error", role });
  });

  const db = drizzle(pool, { schema });
  return { pool, db, role };
}

export async function withBusinessTransaction<T>(
  db: Database,
  context: RlsContext,
  callback: (tx: DatabaseTransaction) => Promise<T>,
): Promise<T> {
  const startedAt = Date.now();
  const span = getTracer("Callivio-db").startSpan("db.transaction", {
    attributes: {
      "db.system": "postgresql",
      "db.operation.name": "transaction",
      "Callivio.actor_type": context.actorType,
    },
  });

  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(rlsContextStatement(context));
      return await callback(tx);
    });
    span.end();
    transactionDurationHistogram.record(Date.now() - startedAt, {
      actor_type: context.actorType,
      outcome: "success",
    });
    return result;
  } catch (error) {
    recordException(error, {
      service: "database",
      operation: "transaction",
      actorType: context.actorType,
    });
    span.recordException(error instanceof Error ? error : new Error(String(error)));
    span.end();
    transactionDurationHistogram.record(Date.now() - startedAt, {
      actor_type: context.actorType,
      outcome: "error",
    });
    throw error;
  }
}

export async function withDispatcherTransaction<T>(
  db: Database,
  callback: (tx: DatabaseTransaction) => Promise<T>,
): Promise<T> {
  return await withBusinessTransaction(db, { actorType: "dispatcher" }, callback);
}

export async function assertDatabaseRole(
  client: DatabaseClient,
  source: Record<string, string | undefined> = process.env,
): Promise<void> {
  if (source.NODE_ENV !== "production" || client.role === "Callivio_migrator") return;
  const result = await client.pool.query<{ role: string; privileged: boolean }>(`
    select current_user as role,
      (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb) as privileged
    from pg_roles where rolname = current_user
  `);
  const effective = result.rows[0];
  if (!effective || effective.role !== client.role || effective.privileged) {
    throw new Error(`Database role assertion failed: expected unprivileged ${client.role}.`);
  }
}

export async function databaseHealthCheck(client: DatabaseClient): Promise<{
  ok: boolean;
  latencyMs: number;
  role: DatabaseRole;
}> {
  const startedAt = Date.now();
  const span = getTracer("Callivio-db").startSpan("db.health_check", {
    attributes: { "db.system": "postgresql", "db.operation.name": "health_check" },
  });
  try {
    await client.db.execute(sql`select 1`);
    const latencyMs = Date.now() - startedAt;
    span.end();
    return { ok: true, latencyMs, role: client.role };
  } catch (error) {
    recordException(error, { service: "database", operation: "health_check", role: client.role });
    span.recordException(error instanceof Error ? error : new Error(String(error)));
    span.end();
    return { ok: false, latencyMs: Date.now() - startedAt, role: client.role };
  }
}

