/**
 * Seed script — populates the database with a demo user and ~90 days
 * of realistic metric snapshots across three providers.
 *
 * Usage: tsx src/db/seed.ts
 *
 * Requires DATABASE_URL environment variable (reads from .env via dotenv-style
 * parsing or process.env directly).
 */

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import * as schema from "./schema";

// ─── Helpers ─────────────────────────────────────────────────────────

/** Format a Date to YYYY-MM-DD in UTC */
function toDateBucket(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Deterministic-ish pseudo-random from seed (mulberry32) */
function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(42);

/** Random float in [min, max) */
function randRange(min: number, max: number): number {
  return min + rand() * (max - min);
}

/** Random integer in [min, max] */
function randInt(min: number, max: number): number {
  return Math.floor(randRange(min, max + 1));
}

// ─── Date range ──────────────────────────────────────────────────────

const DAYS = 90;
// Кончаем сегодняшним UTC-днём: дефолтное окно дашборда последние 30 дней, с фиксированной датой демо пустеет.
const runDate = new Date();
const endDate = new Date(
  Date.UTC(
    runDate.getUTCFullYear(),
    runDate.getUTCMonth(),
    runDate.getUTCDate(),
  ),
);
const startDate = new Date(endDate);
startDate.setUTCDate(startDate.getUTCDate() - DAYS + 1);

function dateRange(): Date[] {
  const dates: Date[] = [];
  const d = new Date(startDate);
  while (d <= endDate) {
    dates.push(new Date(d));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dates;
}

const dates = dateRange();

// ─── Snapshot generators ─────────────────────────────────────────────

type SnapshotRow = typeof schema.metricSnapshots.$inferInsert;

function generateStripeSnapshots(userId: string): SnapshotRow[] {
  const rows: SnapshotRow[] = [];
  // MRR grows from ~2400 to ~4200 with small daily noise
  let mrr = 240000; // cents
  for (const d of dates) {
    // MRR: organic growth ~0.3-0.8% per day with occasional dips
    const growth =
      rand() < 0.15 ? randRange(-0.005, -0.001) : randRange(0.002, 0.008);
    mrr = Math.round(mrr * (1 + growth));
    mrr = Math.max(mrr, 100000); // floor $1000

    // Daily revenue: MRR/30 + random one-time
    const dailyBase = Math.round(mrr / 30);
    const oneTime = rand() < 0.3 ? randInt(5000, 25000) : 0;
    const dailyRevenue = dailyBase + oneTime;

    // Net revenue (after fees ~2.9% + 30c)
    const fees = Math.round(dailyRevenue * 0.029) + 30;
    const netRevenue = dailyRevenue - fees;

    const dateStr = toDateBucket(d);

    rows.push(
      {
        userId,
        provider: "stripe",
        metric: "mrr",
        date: dateStr,
        value: (mrr / 100).toFixed(2),
        currency: "usd",
      },
      {
        userId,
        provider: "stripe",
        metric: "revenue",
        date: dateStr,
        value: (dailyRevenue / 100).toFixed(2),
        currency: "usd",
      },
      {
        userId,
        provider: "stripe",
        metric: "net_revenue",
        date: dateStr,
        value: (netRevenue / 100).toFixed(2),
        currency: "usd",
      },
    );
  }
  return rows;
}

function generateGithubSnapshots(userId: string): SnapshotRow[] {
  const rows: SnapshotRow[] = [];
  // Stars grow from ~320 to ~580
  let stars = 320;

  for (const d of dates) {
    // Some days get 0-5 new stars, occasional viral bump
    const newStars = rand() < 0.05 ? randInt(8, 25) : randInt(0, 5);
    stars += newStars;

    const dateStr = toDateBucket(d);

    rows.push({
      userId,
      provider: "github",
      metric: "stars",
      date: dateStr,
      value: stars.toString(),
      currency: null,
    });
  }
  return rows;
}

function generateNpmSnapshots(userId: string): SnapshotRow[] {
  const rows: SnapshotRow[] = [];
  // Downloads: base ~1200/day, grows slowly, weekday/weekend pattern
  let baseDownloads = 1200;

  for (const d of dates) {
    // Slow growth
    baseDownloads = Math.round(baseDownloads * (1 + randRange(0.001, 0.004)));

    // Weekend dip (~40% less)
    const dayOfWeek = d.getUTCDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const multiplier = isWeekend ? randRange(0.5, 0.7) : randRange(0.85, 1.2);
    const downloads = Math.round(baseDownloads * multiplier);

    const dateStr = toDateBucket(d);

    rows.push({
      userId,
      provider: "npm",
      metric: "downloads",
      date: dateStr,
      value: downloads.toString(),
      currency: null,
    });
  }
  return rows;
}

// ─── Connection seed data ────────────────────────────────────────────

function generateConnections(
  userId: string,
): (typeof schema.connections.$inferInsert)[] {
  return [
    {
      userId,
      provider: "stripe" as const,
      nangoConnectionId: "demo-stripe-conn-001",
      status: "active" as const,
      lastSyncedAt: endDate,
    },
    {
      userId,
      provider: "github" as const,
      nangoConnectionId: "demo-github-conn-001",
      status: "active" as const,
      lastSyncedAt: endDate,
    },
    {
      userId,
      provider: "npm" as const,
      nangoConnectionId: "demo-npm-conn-001",
      status: "active" as const,
      lastSyncedAt: endDate,
    },
  ];
}

// ─── Sync run seed data ──────────────────────────────────────────────

function generateSyncRuns(
  userId: string,
): (typeof schema.syncRuns.$inferInsert)[] {
  const providers = ["stripe", "github", "npm"] as const;
  return providers.map((provider) => ({
    userId,
    provider,
    startedAt: new Date(endDate.getTime() - 5000),
    finishedAt: endDate,
    status: "success" as const,
    rowsWritten: dates.length * (provider === "stripe" ? 3 : 1),
    error: null,
  }));
}

// ─── Main ────────────────────────────────────────────────────────────

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL environment variable is required");
  }

  console.log("Connecting to database...");
  const sql = neon(databaseUrl);
  const db = drizzle({ client: sql, schema });

  // 1. Create demo user
  console.log("Creating demo user...");
  const [demoUser] = await db
    .insert(schema.users)
    .values({
      name: "Demo User",
      email: "demo@pulse.dev",
      emailVerified: new Date(),
    })
    .onConflictDoUpdate({
      target: schema.users.email,
      set: { name: "Demo User", emailVerified: new Date() },
    })
    .returning({ id: schema.users.id });

  const userId = demoUser.id;
  console.log(`  Demo user: ${userId}`);

  // 2. Create connections
  console.log("Creating connections...");
  const connectionRows = generateConnections(userId);
  for (const conn of connectionRows) {
    // Демо-строка не должна затирать реальную connection того же (user, provider),
    // заведённую живым Connect-флоу — при любом конфликте (nangoConnectionId ИЛИ
    // uq_connection_user_provider) просто пропускаем.
    await db.insert(schema.connections).values(conn).onConflictDoNothing();
  }
  console.log(`  ${connectionRows.length} connections created`);

  // 3. Generate and insert snapshots
  console.log("Generating snapshots...");
  const allSnapshots = [
    ...generateStripeSnapshots(userId),
    ...generateGithubSnapshots(userId),
    ...generateNpmSnapshots(userId),
  ];

  // Insert in batches (Neon HTTP has payload limits)
  const BATCH_SIZE = 100;
  let inserted = 0;
  for (let i = 0; i < allSnapshots.length; i += BATCH_SIZE) {
    const batch = allSnapshots.slice(i, i + BATCH_SIZE);
    await db
      .insert(schema.metricSnapshots)
      .values(batch)
      .onConflictDoUpdate({
        target: [
          schema.metricSnapshots.userId,
          schema.metricSnapshots.provider,
          schema.metricSnapshots.metric,
          schema.metricSnapshots.date,
        ],
        set: {
          value: schema.metricSnapshots.value,
          currency: schema.metricSnapshots.currency,
        },
      });
    inserted += batch.length;
  }
  console.log(`  ${inserted} snapshots upserted`);

  // 4. Create sync runs
  console.log("Creating sync runs...");
  const syncRunRows = generateSyncRuns(userId);
  for (const run of syncRunRows) {
    await db.insert(schema.syncRuns).values(run);
  }
  console.log(`  ${syncRunRows.length} sync runs created`);

  // 5. Summary
  console.log("\nSeed complete!");
  console.log(
    `  Date range: ${toDateBucket(startDate)} to ${toDateBucket(endDate)}`,
  );
  console.log(`  Providers: stripe, github, npm`);
  console.log(`  Total snapshots: ${allSnapshots.length}`);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
