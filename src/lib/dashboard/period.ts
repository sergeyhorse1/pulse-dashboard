// Разрешение периода дашборда из URL-параметров (ADR-004). Всё в UTC-днях,
// чтобы совпадать с дата-бакетом снапшотов (см. date-bucket.ts). Период плюс
// РАВНЫЙ предыдущий период (для delta KPI) считаются здесь единой чистой
// функцией — иначе легко получить рассинхрон длины окна между KPI и графиком.

const DAY_MS = 86_400_000;
const DEFAULT_DAYS = 30;

export type Period = {
  from: string; // YYYY-MM-DD (UTC), включительно
  to: string; // YYYY-MM-DD (UTC), включительно
  prevFrom: string; // начало предыдущего окна той же длины
  prevTo: string; // конец предыдущего окна (день перед from)
  days: number; // длина окна в днях
};

function parseUtc(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function toDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

// from/to уже провалидированы searchParams-схемой (YYYY-MM-DD | undefined).
// Недостающую границу достраиваем дефолтом; перевёрнутый диапазон (from>to)
// разворачиваем, а не роняем — вход из URL недоверенный.
export function resolvePeriod(
  params: { from?: string; to?: string },
  now: Date,
): Period {
  const todayMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );

  let fromMs = params.from ? parseUtc(params.from) : undefined;
  let toMs = params.to ? parseUtc(params.to) : undefined;

  if (fromMs === undefined && toMs === undefined) {
    toMs = todayMs;
    fromMs = todayMs - (DEFAULT_DAYS - 1) * DAY_MS;
  } else if (fromMs === undefined) {
    fromMs = (toMs as number) - (DEFAULT_DAYS - 1) * DAY_MS;
  } else if (toMs === undefined) {
    toMs = fromMs + (DEFAULT_DAYS - 1) * DAY_MS;
  }

  if ((fromMs as number) > (toMs as number)) {
    [fromMs, toMs] = [toMs, fromMs];
  }

  const days = Math.round(((toMs as number) - (fromMs as number)) / DAY_MS) + 1;
  const prevToMs = (fromMs as number) - DAY_MS;
  const prevFromMs = prevToMs - (days - 1) * DAY_MS;

  return {
    from: toDay(fromMs as number),
    to: toDay(toMs as number),
    prevFrom: toDay(prevFromMs),
    prevTo: toDay(prevToMs),
    days,
  };
}

// Список UTC-дней [from; to] включительно — ось X area-графика (пропуски → 0).
export function enumerateDays(from: string, to: string): string[] {
  const out: string[] = [];
  let cursor = parseUtc(from);
  const end = parseUtc(to);
  while (cursor <= end) {
    out.push(toDay(cursor));
    cursor += DAY_MS;
  }
  return out;
}
