/**
 * N8: клиентская пагинация списков (страница заказов админки).
 * Чистая функция — slice по странице с клампом: page за пределами
 * [1, totalPages] притягивается к границам (фильтр/realtime могут
 * уменьшить список под активной страницей).
 */

export interface PaginatedSlice<T> {
  /** Элементы текущей страницы. */
  items: T[];
  /** Страница после клампа (1-based). */
  page: number;
  /** Всего страниц (минимум 1 — пустой список тоже «одна страница»). */
  totalPages: number;
}

export function paginate<T>(items: readonly T[], page: number, pageSize: number): PaginatedSlice<T> {
  const size = Math.max(1, Math.floor(pageSize));
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const safePage = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const start = (safePage - 1) * size;
  return {
    items: items.slice(start, start + size),
    page: safePage,
    totalPages,
  };
}