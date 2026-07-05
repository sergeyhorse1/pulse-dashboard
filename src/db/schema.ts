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

// ─── Enums ───────────────────────────────────────────────────────────

export const providerEnum = pgEnum("provider", [
  "stripe",
  "gumroad",
  "github",
  "npm",
  "twitter",
]);

export const connectionStatusEnum = pgEnum("connection_status", [
  "active",
  "error",
  "disconnected",
]);

export const metricEnum = pgEnum("metric", [
  "mrr",
  "revenue",
  "net_revenue",
  "stars",
  "downloads",
  "followers",
]);

export const syncStatusEnum = pgEnum("sync_status", [
  "success",
  "error",
  "partial",
]);

// ─── Auth.js v5 tables ──────────────────────────────────────────────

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

// ─── Connections ─────────────────────────────────────────────────────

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
  // Идемпотентность connect: одна строка на (пользователь, провайдер) —
  // повторный connect делает upsert по этому ключу, не плодит дубль.
  (t) => [unique("uq_connection_user_provider").on(t.userId, t.provider)],
);

// ─── Metric Snapshots ────────────────────────────────────────────────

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
    // Дашборд-агрегации: фильтр userId+provider+metric, range по date.
    index("idx_snapshot_lookup").on(t.userId, t.provider, t.metric, t.date),
    // MetricsTable сортирует по date/value в рамках одного userId. Композит
    // выше не помогает упорядочить по date/value (provider/metric идут раньше в
    // ключе) → был seq-scan. Отдельные (userId,date)/(userId,value) дают
    // index-scan под LIMIT-страницу.
    index("idx_snapshot_user_date").on(t.userId, t.date),
    index("idx_snapshot_user_value").on(t.userId, t.value),
  ],
);

// ─── Sync Runs ───────────────────────────────────────────────────────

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

// ─── Relations ───────────────────────────────────────────────────────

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
