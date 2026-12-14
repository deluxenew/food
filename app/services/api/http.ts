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

  return $fetch<T>(`${path}${buildQuery(options.query)}`, {
    baseURL: config.public.apiBaseUrl || undefined,
    method: options.method ?? 'GET',
    body: options.body,
    headers,
    timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    signal: options.signal,
    // N8: идемпотентные GET — одна повторная попытка на сетевых ошибках/5xx
    // (семантика ofetch retry). Мутации (POST/PATCH/DELETE) не ретраятся:
    // повтор мог бы задвоить заказ/операцию.
    retry: (options.method ?? 'GET') === 'GET' ? 1 : 0,
  });
}

/**
 * Общий поток: сессия из cookie → запрос → 401 на клиенте с refresh-локом →
 * повтор с новым токеном или нормализованная ошибка.
 * На сервере 401 не ретраится (refresh загрязнил бы cookies) — сразу ошибка.
 *
 * Проактивный refresh: sp_session истёк (accessToken пустой), sp_refresh жив —
 * refresh выполняется ДО запроса, чтобы запрос не уходил без токена.
 */
async function withRefresh<T>(run: (token: string | null) => Promise<T>): Promise<T> {
  let session = readSessionCookie();
  if (session && !session.accessToken && session.refreshToken && import.meta.client) {
    const refreshed = await refreshAccessToken(session.refreshToken);
    if (refreshed) session = refreshed;
  }
  try {
    return await run(session?.accessToken || null);
  } catch (error) {
    if (isUnauthorized(error) && session?.refreshToken && import.meta.client) {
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
