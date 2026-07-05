import { sql } from "drizzle-orm";

import { metricSnapshots, syncRuns } from "@/db/schema";
import { db } from "@/lib/db";

import type { Provider, SnapshotInput } from "./types";

const BATCH_SIZE = 100; // Neon HTTP payload-лимит

// Идемпотентная запись снапшотов: UPSERT по UNIQUE(userId,provider,metric,date).
// Повторный синк за тот же UTC-день не плодит дубль — конфликт по ключу
// обновляет value/currency. Это ЕДИНСТВЕННЫЙ путь записи снапшотов (cron-синк,
// ручной триггер, бэкфилл — все идут сюда), поэтому идемпотентность одна на всех.
export async function upsertSnapshots(rows: SnapshotInput[]): Promise<number> {
  let written = 0;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    await db
      .insert(metricSnapshots)
      .values(batch)
      .onConflictDoUpdate({
        target: [
          metricSnapshots.userId,
          metricSnapshots.provider,
          metricSnapshots.metric,
          metricSnapshots.date,
        ],
        set: {
          value: sql`excluded.value`,
          currency: sql`excluded.currency`,
        },
      });
    written += batch.length;
  }
  return written;
}

export type SyncRunResult = {
  userId: string;
  provider: Provider;
  startedAt: Date;
  finishedAt: Date;
  status: "success" | "error" | "partial";
  rowsWritten: number;
  error?: string | null;
};

// Аудит одного прогона синка — пишется И на success, И на error (rowsWritten
// отражает реально записанное). Источник токенов сюда не попадает: только
// исход прогона и число строк.
export async function recordSyncRun(run: SyncRunResult): Promise<void> {
  await db.insert(syncRuns).values({
    userId: run.userId,
    provider: run.provider,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    status: run.status,
    rowsWritten: run.rowsWritten,
    error: run.error ?? null,
  });
}
