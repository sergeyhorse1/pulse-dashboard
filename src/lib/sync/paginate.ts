// Собираем все страницы окна: на одной синк перезапишет уже корректную метрику усечённой, и заниженное значение закрепится навсегда.
export async function collectCursorPages<T extends { id?: string }>(
  fetchPage: (startingAfter?: string) => Promise<{ data: T[]; hasMore: boolean }>,
  maxPages = 50,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const { data, hasMore } = await fetchPage(cursor);
    items.push(...data);
    if (!hasMore || data.length === 0) return items;
    cursor = data[data.length - 1]?.id;
    if (cursor === undefined) return items;
  }
  return items;
}

export async function collectOffsetPages<T>(
  fetchPage: (page: number) => Promise<T[]>,
  pageSize: number,
  maxPages = 20,
): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const data = await fetchPage(page);
    items.push(...data);
    if (data.length < pageSize) return items;
  }
  return items;
}
