// Единый канон дата-бакета для UNIQUE(userId, provider, metric, date).
// ВСЕ пути записи снапшотов (cron-синк, ручной триггер, бэкфилл, нормализация,
// seed) обязаны бакетить дату ТОЛЬКО через эти функции. Если один путь возьмёт
// день из локальной TZ, а другой из UTC, синк у полуночи создаст второй ряд за
// «тот же» день и идемпотентность тихо пробьётся. Канон — календарный день в UTC.

// Момент времени → YYYY-MM-DD в UTC.
export function toDateBucket(instant: Date): string {
  return instant.toISOString().slice(0, 10);
}

// Unix-секунды (как отдаёт Stripe в поле created) → UTC-день.
export function unixSecondsToDateBucket(seconds: number): string {
  return toDateBucket(new Date(seconds * 1000));
}

// Список UTC-дней [начало; сегодня] для бэкфилла на N дней назад включительно.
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
