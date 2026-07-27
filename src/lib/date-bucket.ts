// Все пути записи снапшотов бакетят день только отсюда: возьми один из них локальную TZ вместо UTC, и синк у полуночи пробьёт UNIQUE вторым рядом за тот же день.
export function toDateBucket(instant: Date): string {
  return instant.toISOString().slice(0, 10);
}

export function unixSecondsToDateBucket(seconds: number): string {
  return toDateBucket(new Date(seconds * 1000));
}

export function dateBucketsBack(days: number, now: Date): string[] {
  const buckets: string[] = [];
  const cursor = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  cursor.setUTCDate(cursor.getUTCDate() - (days - 1));
  for (let i = 0; i < days; i++) {
    buckets.push(toDateBucket(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return buckets;
}
