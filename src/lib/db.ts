import "server-only";

import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";

import { env } from "@/lib/env";

function createDb(): NeonHttpDatabase {
  const sql = neon(env.DATABASE_URL);
  return drizzle({ client: sql });
}

const globalForDb = globalThis as unknown as {
  db: NeonHttpDatabase | undefined;
};

export const db = globalForDb.db ?? createDb();

if (process.env.NODE_ENV !== "production") {
  globalForDb.db = db;
}
