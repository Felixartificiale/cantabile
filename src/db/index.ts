import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schemaTypes from "./schema";

export type StorageMode = "postgres" | "pglite";

export type AppDatabase =
  | NodePgDatabase<typeof schemaTypes>
  | PgliteDatabase<typeof schemaTypes>;

type GlobalDatabaseState = typeof globalThis & {
  __cerDatabasePromise?: Promise<AppDatabase>;
  __cerPostgresPool?: import("pg").Pool;
};

const globalDatabase = globalThis as GlobalDatabaseState;

export function getStorageMode(): StorageMode {
  const configured = process.env.CER_DB_DRIVER?.trim().toLowerCase();
  if (configured === "pglite" || configured === "postgres") return configured;
  return process.env.DATABASE_URL ? "postgres" : "pglite";
}

export function getLocalDataDirectory() {
  if (process.env.CER_PGLITE_DATA_DIR) {
    return process.env.CER_PGLITE_DATA_DIR;
  }
  return path.join(process.cwd(), "data", "pglite");
}

async function createDatabase(): Promise<AppDatabase> {
  const mode = getStorageMode();

  if (mode === "pglite") {
    const dataDirectory = getLocalDataDirectory();
    await mkdir(dataDirectory, { recursive: true });
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const client = new PGlite(dataDirectory);
    await client.waitReady;
    const database = drizzle(client, { schema: schemaTypes });
    await migrate(database, {
      migrationsFolder: path.join(process.cwd(), "drizzle"),
    });
    return database;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL è obbligatoria quando CER_DB_DRIVER=postgres.",
    );
  }

  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { Pool } = await import("pg");
  const pool =
    globalDatabase.__cerPostgresPool ??
    new Pool({
      connectionString: databaseUrl,
      max: process.env.VERCEL ? 3 : 10,
    });
  if (process.env.NODE_ENV !== "production") {
    globalDatabase.__cerPostgresPool = pool;
  }
  return drizzle(pool, { schema: schemaTypes });
}

export async function getDb() {
  if (!globalDatabase.__cerDatabasePromise) {
    globalDatabase.__cerDatabasePromise = createDatabase().catch((error) => {
      globalDatabase.__cerDatabasePromise = undefined;
      throw error;
    });
  }
  return globalDatabase.__cerDatabasePromise;
}

export async function checkDatabase() {
  const database = await getDb();
  const { sql } = await import("drizzle-orm");
  await database.execute(sql`select 1`);
  return true;
}

export function isLocalMode() {
  return getStorageMode() === "pglite";
}