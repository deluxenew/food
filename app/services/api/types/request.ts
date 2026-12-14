/** Контракт опций запроса к реальному API. */

export type HttpMethod = 'GET' | 'HEAD' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export type QueryValue = string | number | boolean | undefined | null;

export interface ApiRequestOptions {
  method?: HttpMethod;
  /** Тело запроса: JSON-объект (или BodyInit для спец-случаев). */
  body?: Record<string, unknown> | BodyInit | null;
  query?: Record<string, QueryValue>;
  headers?: Record<string, string>;
  /** Переопределяет tenant для запроса (X-Tenant-Slug). */
  tenantSlug?: string;
  /** Таймаут запроса в мс (по умолчанию 15000, см. http.ts). */
  timeoutMs?: number;
  /** Внешний сигнал отмены (AbortController). */
  signal?: AbortSignal;
}

/** Метаданные список-ответов backend (конверт {data, meta}). */
export interface ListMeta {
  page?: number;
  pageSize?: number;
  total?: number;
  /** Всего страниц (R3-2: серверная пагинация; backend может не отдавать). */
  totalPages?: number;
  hasMore?: boolean;
}

/** Результат списочного запроса: элементы + meta пагинации. */
export interface ApiListResult<T> {
  items: T[];
  meta: ListMeta;
}