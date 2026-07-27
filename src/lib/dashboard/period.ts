const DAY_MS = 86_400_000;
const DEFAULT_DAYS = 30;

export type Period = {
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  days: number;
};

function parseUtc(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function toDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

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

  // Диапазон из URL приходит недоверенным, поэтому перевёрнутый разворачиваем, а не роняем страницу.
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
