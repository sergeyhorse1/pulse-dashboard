import { relations } from "drizzle-orm";
import {
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { METRICS } from "@/lib/metrics";
import { PROVIDERS } from "@/lib/providers";

// Enum деривится от константы, а не наоборот: список нужен клиенту, а drizzle в клиентский бандл ехать не должен.
export const providerEnum = pgEnum("provider", PROVIDERS);

export const connectionStatusEnum = pgEnum("connection_status", [
  "active",
  "error",
  "disconnected",
]);

export const metricEnum = pgEnum("metric", METRICS);

export const syncStatusEnum = pgEnum("sync_status", [
  "success",
  "error",
  "partial",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  image: text("image"),
});

export const accounts = pgTable(
  "accounts",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

export const connections = pgTable(
  "connections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: providerEnum("provider").notNull(),
    nangoConnectionId: text("nango_connection_id").unique().notNull(),
    status: connectionStatusEnum("status").notNull().default("active"),
    lastSyncedAt: timestamp("last_synced_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (t) => [unique("uq_connection_user_provider").on(t.userId, t.provider)],
);

export const metricSnapshots = pgTable(
  "metric_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: providerEnum("provider").notNull(),
    metric: metricEnum("metric").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    value: numeric("value", { precision: 20, scale: 2 }).notNull(),
    currency: text("currency"),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (t) => [
    unique("uq_snapshot").on(t.userId, t.provider, t.metric, t.date),
    index("idx_snapshot_lookup").on(t.userId, t.provider, t.metric, t.date),
    // Композит выше не годится для сортировки по date/value: provider и metric идут в ключе раньше, отсюда был seq-scan.
    index("idx_snapshot_user_date").on(t.userId, t.date),
    index("idx_snapshot_user_value").on(t.userId, t.value),
  ],
);

export const syncRuns = pgTable("sync_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  provider: providerEnum("provider").notNull(),
  startedAt: timestamp("started_at", { mode: "date" }).defaultNow().notNull(),
  finishedAt: timestamp("finished_at", { mode: "date" }),
  status: syncStatusEnum("status").notNull(),
  rowsWritten: integer("rows_written").default(0).notNull(),
  error: text("error"),
});

export const usersRelations = relations(users, ({ many }) => ({
  accounts: many(accounts),
  sessions: many(sessions),
  connections: many(connections),
  metricSnapshots: many(metricSnapshots),
  syncRuns: many(syncRuns),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const connectionsRelations = relations(connections, ({ one }) => ({
  user: one(users, { fields: [connections.userId], references: [users.id] }),
}));

export const metricSnapshotsRelations = relations(
  metricSnapshots,
  ({ one }) => ({
    user: one(users, {
      fields: [metricSnapshots.userId],
      references: [users.id],
    }),
  }),
);

export const syncRunsRelations = relations(syncRuns, ({ one }) => ({
  user: one(users, { fields: [syncRuns.userId], references: [users.id] }),
}));
