/** Общие примитивы, используемые во всех доменах. */

export type ID = string;

/** Tenant-slug: семантический алиас string (N9-9), брендинг доменных полей. */
export type TenantSlug = string;

/** Дата-время в ISO 8601 (UTC). */
export type ISODateTime = string;

/** Сумма в минимальных единицах валюты (копейки). Никогда не float. */
export type MoneyCents = number;

export type CurrencyCode = string;

/**
 * GeoJSON Polygon (K1): кольцо вершин `[lon, lat]`, замкнутое (первая вершина
 * повторяет последнюю). Рабочая зона курьера и зона доставки тенанта.
 */
export interface GeoPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  items: T[];
  pagination: Pagination;
}

export interface ListQuery {
  page?: number;
  pageSize?: number;
  search?: string;
}

/** Тон bейджей/статусов в UI. */
export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

/** Колонка табличного UI-компонента. */
export interface TableColumn {
  key: string;
  label: string;
}

/** Нормализованная ошибка API (см. services/api/interceptors.ts). */
export interface ApiError {
  code: string;
  message: string;
  status?: number;
  details?: unknown;
}