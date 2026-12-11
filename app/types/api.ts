/** Общие DTO-обёртки API-ответов. */

import type { Pagination } from './common';

export interface ApiEnvelope<T> {
  data: T;
}

export interface ApiListEnvelope<T> {
  items: T[];
  pagination: Pagination;
}