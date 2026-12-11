/** Контракт ответов реального API (placeholder-соглашение). */

import type { Pagination } from '../../../types/common';

export interface ApiSuccess<T> {
  data: T;
}

export interface ApiListSuccess<T> {
  items: T[];
  pagination: Pagination;
}