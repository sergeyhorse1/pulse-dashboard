// Пагинация провайдеров. Без неё синк тянет одну страницу (limit 100) и, из-за
// upsert `set = excluded.value`, ПЕРЕЗАПИСЫВАЕТ уже записанную корректную метрику
// усечённой (выручка/MRR/stars навсегда занижаются, каждый синк подтверждает
// заниженное). Поэтому собираем ВСЕ страницы окна, с потолком на число страниц.

// Курсорная пагинация (Stripe list: `has_more` + `starting_after` = id последнего).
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
    if (cursor === undefined) return items; // нечем двигать курсор — стоп, не крутим впустую
  }
  return items;
}

// Постраничная по индексу (GitHub `page`): страница короче pageSize → последняя.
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
