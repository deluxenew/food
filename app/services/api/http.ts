/**
 * Настроенный $fetch для реального backend.
 * В mock-режиме этот модуль не используется — сервисы отдают mock-данные.
 *
 * Контракт backend:
 *  - успех: конверт {data: T} (списки дополнительно несут meta);
 *  - ошибка: {error:{code,message,details,requestId}} (нормализуется в toApiError).
 *
 * P2-5: таймаут по умолчанию, X-Request-ID на каждый запрос, signal отмены,
 * apiFetchList для списков с meta-пагинацией.
 */

import type { ApiListResult, ApiRequestOptions, ListMeta, QueryValue } from './types/request';
import { isUnauthorized, refreshAccessToken, toApiError } from './interceptors';
import { readSessionCookie, readTenantCookie } from './cookies';
import { isValidTenantSlug } from '../../utils/tenant';
import { safeUUID } from '../../utils/uuid';

/** Таймаут запроса по умолчанию: не висим вечно на мёртвом backend. */
const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * R3-1: явная retry-политика идемпотентных запросов (GET/HEAD) — раньше
 * полагались на дефолты ofetch (retry:1 ретраил ЛЮБЫЕ ошибки, включая
 * 4xx/5xx-ответы). Явный retryStatusCodes ограничивает повторы сетевыми
 * сбоями и временными 5xx; retryDelay — пауза между попытками.
 * Мутации (POST/PATCH/PUT/DELETE) не ретраятся вовсе: повтор мог бы
 * задвоить заказ/операцию.
 */
const IDEMPOTENT_RETRY_COUNT = 1;
const RETRY_STATUS_CODES = [408, 429, 500, 502, 503, 504] as const;
const RETRY_DELAY_MS = 300;

function buildQuery(query?: Record<string, QueryValue>): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/** Разворачивает конверт {data: T} → T. Пустые тела (204) и non-object проходят как есть. */
function unwrapEnvelope<T>(body: unknown): T {
  if (typeof body === 'object' && body !== null && 'data' in body) {
    return (body as { data: T }).data;
  }
  return body as T;
}

/** Списочный конверт {data: T[], meta} → items + meta (meta может отсутствовать). */
function toListResult<T>(body: unknown): ApiListResult<T> {
  if (typeof body === 'object' && body !== null && 'data' in body) {
    const envelope = body as { data: T[]; meta?: ListMeta };
    return { items: envelope.data, meta: envelope.meta ?? {} };
  }
  return { items: (body as T[]) ?? [], meta: {} };
}

async function rawRequest<T>(path: string, options: ApiRequestOptions, token: string | null): Promise<T> {
  const config = useRuntimeConfig();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    // P2-5: трассировка запросов — каждый запрос несёт уникальный X-Request-ID.
    'X-Request-ID': safeUUID(),
    // S3: CSRF-защита cookie-эндпоинтов backend (refresh/logout требуют этот
    // заголовок; кастомный заголовок чужой origin без CORS-preflight не ставит).
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers ?? {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  // Невалидный slug (мусор из query/cookie) в заголовок не ставим —
  // backend сам вернёт ошибку контекста тенанта.
  const tenantSlug = options.tenantSlug ?? readTenantCookie();
  if (tenantSlug && isValidTenantSlug(tenantSlug)) {
    headers['X-Tenant-Slug'] = tenantSlug;
  }

  // R3-1: ретраим только идемпотентные GET/HEAD и только по явному списку
  // статусов; мутации — retry:0 (защита от двойного списания/дублей).
  const method = options.method ?? 'GET';
  const idempotent = method === 'GET' || method === 'HEAD';

  return $fetch<T>(`${path}${buildQuery(options.query)}`, {
    baseURL: config.public.apiBaseUrl || undefined,
    method,
    body: options.body,
    // S3: backend refresh-токен — httpOnly-cookie refresh_token; браузер должен
    // прикладывать cookie (refresh/logout). CORS backend: credentials: true.
    credentials: 'include',
    headers,
    timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    signal: options.signal,
    ...(idempotent
      ? {
          retry: IDEMPOTENT_RETRY_COUNT,
          retryStatusCodes: [...RETRY_STATUS_CODES],
          retryDelay: RETRY_DELAY_MS,
        }
      : { retry: 0 }),
  });
}

/**
 * Общий поток: сессия из cookie → запрос → 401 на клиенте с refresh-локом →
 * повтор с новым токеном или нормализованная ошибка.
 * На сервере 401 не ретраится (refresh загрязнил бы cookies) — сразу ошибка.
 *
 * Проактивный refresh: sp_session истёк (accessToken пустой), sp_refresh с user
 * жив — refresh выполняется ДО запроса, чтобы запрос не уходил без токена.
 * S3: гейт — наличие сессии (user в sp_refresh), а не JS-токена: real-refresh
 * работает через httpOnly-cookie backend (refresh_token), JS его не видит.
 */
async function withRefresh<T>(run: (token: string | null) => Promise<T>): Promise<T> {
  let session = readSessionCookie();
  if (session && !session.accessToken && import.meta.client) {
    const refreshed = await refreshAccessToken(session.refreshToken);
    if (refreshed) session = refreshed;
  }
  try {
    return await run(session?.accessToken || null);
  } catch (error) {
    if (isUnauthorized(error) && session && import.meta.client) {
      const refreshed = await refreshAccessToken(session.refreshToken);
      if (refreshed) {
        return run(refreshed.accessToken);
      }
      // Refresh не удался — падаем в нормализованную ошибку ниже.
    }
    throw toApiError(error);
  }
}

/** Единственная точка входа в real API (конверт {data} → T). */
export function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  return withRefresh((token) => rawRequest<T>(path, options, token).then((body) => unwrapEnvelope<T>(body)));
}

/** Точка входа для списков: возвращает items + meta пагинации (P2-5). */
export function apiFetchList<T>(path: string, options: ApiRequestOptions = {}): Promise<ApiListResult<T>> {
  return withRefresh((token) => rawRequest<unknown>(path, options, token).then((body) => toListResult<T>(body)));
}
