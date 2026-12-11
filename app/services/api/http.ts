/**
 * Настроенный $fetch для реального backend.
 * В mock-режиме этот модуль не используется — сервисы отдают mock-данные.
 */

import type { ApiRequestOptions, QueryValue } from './types/request';
import { isUnauthorized, refreshAccessToken, toApiError } from './interceptors';
import type { AuthSession } from '../../types/domains/auth';

export const SESSION_COOKIE = 'sp_session';
export const TENANT_COOKIE = 'sp_tenant_slug';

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

function readSession(): AuthSession | null {
  try {
    const raw = useCookie<AuthSession | null>(SESSION_COOKIE, {
      default: () => null,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: 'lax',
    }).value;
    return raw;
  } catch {
    return null;
  }
}

function readTenantSlugFromCookie(): string | null {
  try {
    return useCookie<string | null>(TENANT_COOKIE, { default: () => null }).value;
  } catch {
    return null;
  }
}

async function rawFetch<T>(path: string, options: ApiRequestOptions, token: string | null): Promise<T> {
  const config = useRuntimeConfig();
  const headers: Record<string, string> = { Accept: 'application/json', ...(options.headers ?? {}) };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const tenantSlug = options.tenantSlug ?? readTenantSlugFromCookie();
  if (tenantSlug) {
    headers['X-Tenant-Slug'] = tenantSlug;
  }

  return $fetch<T>(`${path}${buildQuery(options.query)}`, {
    baseURL: config.public.apiBaseUrl || undefined,
    method: options.method ?? 'GET',
    body: options.body,
    headers,
  });
}

/**
 * Единственная точка входа в real API.
 * 401 → placeholder refresh token flow → повтор или нормализованная ошибка.
 */
export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const session = readSession();
  try {
    return await rawFetch<T>(path, options, session?.accessToken ?? null);
  } catch (error) {
    if (isUnauthorized(error) && session?.refreshToken) {
      // Placeholder: реальный refresh-эндпоинт появится на backend.
      const refreshed = await refreshAccessToken(session.refreshToken);
      if (refreshed) {
        return rawFetch<T>(path, options, refreshed.accessToken);
      }
    }
    throw toApiError(error);
  }
}