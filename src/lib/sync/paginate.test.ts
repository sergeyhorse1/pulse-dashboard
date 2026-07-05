import { describe, expect, it, vi } from "vitest";

import { collectCursorPages, collectOffsetPages } from "./paginate";

describe("collectCursorPages (Stripe-курсор)", () => {
  it("склеивает все страницы, двигает курсор по id последнего элемента", async () => {
    const pages: Record<string, { data: { id: string }[]; hasMore: boolean }> = {
      __start: { data: [{ id: "a" }, { id: "b" }], hasMore: true },
      b: { data: [{ id: "c" }, { id: "d" }], hasMore: true },
      d: { data: [{ id: "e" }], hasMore: false },
    };
    const fetchPage = vi.fn((after?: string) => Promise.resolve(pages[after ?? "__start"]));
    const all = await collectCursorPages(fetchPage);
    expect(all.map((r) => r.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it("одна страница без has_more → один запрос", async () => {
    const fetchPage = vi.fn(() => Promise.resolve({ data: [{ id: "x" }], hasMore: false }));
    expect(await collectCursorPages(fetchPage)).toHaveLength(1);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("потолок maxPages не даёт крутить бесконечно при вечном has_more", async () => {
    let n = 0;
    const fetchPage = vi.fn(() => Promise.resolve({ data: [{ id: `id${n++}` }], hasMore: true }));
    const all = await collectCursorPages(fetchPage, 3);
    expect(all).toHaveLength(3);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it("пустая страница обрывает цикл", async () => {
    const fetchPage = vi.fn(() => Promise.resolve({ data: [], hasMore: true }));
    expect(await collectCursorPages(fetchPage)).toEqual([]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });
});

describe("collectOffsetPages (GitHub-страницы)", () => {
  it("тянет до неполной страницы", async () => {
    const pages: Record<number, number[]> = { 1: [1, 2], 2: [3, 4], 3: [5] };
    const fetchPage = vi.fn((p: number) => Promise.resolve(pages[p] ?? []));
    const all = await collectOffsetPages(fetchPage, 2);
    expect(all).toEqual([1, 2, 3, 4, 5]);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it("полная последняя страница + пустая следующая корректно завершает", async () => {
    const pages: Record<number, number[]> = { 1: [1, 2], 2: [] };
    const fetchPage = vi.fn((p: number) => Promise.resolve(pages[p] ?? []));
    expect(await collectOffsetPages(fetchPage, 2)).toEqual([1, 2]);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("потолок maxPages ограничивает", async () => {
    const fetchPage = vi.fn(() => Promise.resolve([1, 2]));
    await collectOffsetPages(fetchPage, 2, 4);
    expect(fetchPage).toHaveBeenCalledTimes(4);
  });
});
