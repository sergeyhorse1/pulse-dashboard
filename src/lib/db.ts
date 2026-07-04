import "server-only";

import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";

import * as schema from "@/db/schema";
import { env } from "@/lib/env";

type Database = NeonHttpDatabase<typeof schema>;

function createDb(): Database {
  const sql = neon(env.DATABASE_URL);
  return drizzle({ client: sql, schema });
}

const globalForDb = globalThis as unknown as {
  db: Database | undefined;
};

export const db = globalForDb.db ?? createDb();

if (process.env.NODE_ENV !== "production") {
  globalForDb.db = db;
}

export type { Database };
