/**
 * Настроенный $fetch для реального backend.
 * В mock-режиме этот модуль не используется — сервисы отдают mock-данные.
 *
 * Контракт backend:
 *  - успех: конверт {data: T} (списки дополнительно несут meta);
 *  - ошибка: {error:{code,message,details,requestId}} (нормализуется в toApiError).
 */

import type { ApiRequestOptions, QueryValue } from './types/request';
import { isUnauthorized, refreshAccessToken, toApiError } from './interceptors';
import { readSessionCookie, readTenantCookie } from './cookies';
import { isValidTenantSlug } from '../../utils/tenant';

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

async function rawFetch<T>(path: string, options: ApiRequestOptions, token: string | null): Promise<T> {
  const config = useRuntimeConfig();
  const headers: Record<string, string> = { Accept: 'application/json', ...(options.headers ?? {}) };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  // Невалидный slug (мусор из query/cookie) в заголовок не ставим —
  // backend сам вернёт ошибку контекста тенанта.
  const tenantSlug = options.tenantSlug ?? readTenantCookie();
  if (tenantSlug && isValidTenantSlug(tenantSlug)) {
    headers['X-Tenant-Slug'] = tenantSlug;
  }

  const body = await $fetch<unknown>(`${path}${buildQuery(options.query)}`, {
    baseURL: config.public.apiBaseUrl || undefined,
    method: options.method ?? 'GET',
    body: options.body,
    headers,
  });

  return unwrapEnvelope<T>(body);
}

/**
 * Единственная точка входа в real API.
 * 401 → client-only refresh (общий in-flight lock) → повтор или нормализованная ошибка.
 * На сервере 401 не ретраится (refresh загрязнил бы cookies) — сразу нормализованная ошибка.
 */
export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const session = readSessionCookie();
  try {
    return await rawFetch<T>(path, options, session?.accessToken ?? null);
  } catch (error) {
    if (isUnauthorized(error) && session?.refreshToken && import.meta.client) {
      const refreshed = await refreshAccessToken(session.refreshToken);
      if (refreshed) {
        return rawFetch<T>(path, options, refreshed.accessToken);
      }
      // Refresh не удался — падаем в нормализованную ошибку ниже.
    }
    throw toApiError(error);
  }
}