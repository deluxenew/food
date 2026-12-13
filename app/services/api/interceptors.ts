/** Интерсепторы/обработка ошибок реального API. */

import type { ApiError } from '../../types/common';
import type { AuthSession } from '../../types/domains/auth';
import { readSessionCookie, writeSessionCookie } from './cookies';

/** TTL access-токена (совпадает с backend: 15 минут) — для expiresAt, т.к. backend не отдаёт expiresIn. */
const ACCESS_TTL_MS = 15 * 60 * 1000;

/** Только 401. 403 (например, гостевой трекинг с @OptionalAuth) пробрасывается без refresh. */
export function isUnauthorized(error: unknown): boolean {
  return readStatus(error) === 401;
}

function readStatus(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null) {
    const candidate = error as {
      statusCode?: number;
      status?: number;
      response?: { status?: number };
    };
    return candidate.statusCode ?? candidate.status ?? candidate.response?.status;
  }
  return undefined;
}

/**
 * In-flight lock: если несколько запросов получили 401 одновременно,
 * refresh выполняется один раз, остальные переиспользуют тот же промис.
 */
let inFlightRefresh: Promise<AuthSession | null> | null = null;

/**
 * Реальный refresh: POST /auth/refresh {refreshToken} → {accessToken, refreshToken}.
 * Только client (refresh на SSR загрязнит cookies между запросами). Результат
 * объединяется с user существующей сессии и обновляет cookie sp_session/sp_refresh.
 * Null при неудаче.
 */
export function refreshAccessToken(refreshToken: string): Promise<AuthSession | null> {
  if (inFlightRefresh) return inFlightRefresh;
  inFlightRefresh = doRefresh(refreshToken).finally(() => {
    inFlightRefresh = null;
  });
  return inFlightRefresh;
}

async function doRefresh(refreshToken: string): Promise<AuthSession | null> {
  // Refresh запрещён на сервере: cookie-сессия общая для SSR-запросов.
  if (!import.meta.client) return null;

  const session = readSessionCookie();
  const token = session?.refreshToken ?? refreshToken;
  if (!token) return null;

  const config = useRuntimeConfig();
  try {
    const body = await $fetch<{ data?: { accessToken?: string; refreshToken?: string } }>(
      `${config.public.apiBaseUrl}/auth/refresh`,
      {
        method: 'POST',
        body: { refreshToken: token },
        headers: { Accept: 'application/json' },
      },
    );
    const tokens = body?.data;
    if (!tokens?.accessToken) return null;
    const next: AuthSession = {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken ?? token,
      // user берём из текущей сессии (backend refresh его не возвращает).
      user: session?.user ?? ({ id: '', name: '', email: '', role: 'client', tenantSlug: null, avatarUrl: null, createdAt: new Date().toISOString() }),
      expiresAt: new Date(Date.now() + ACCESS_TTL_MS).toISOString(),
    };
    writeSessionCookie(next);
    return next;
  } catch {
    return null;
  }
}

/** Нормализует ошибку $fetch в единый ApiError (backend-конверт {error:{...}}). */
export function toApiError(error: unknown): ApiError {
  if (typeof error === 'object' && error !== null) {
    const candidate = error as {
      statusCode?: number;
      status?: number;
      response?: { status?: number };
      data?: {
        error?: { code?: string; message?: string; details?: unknown };
        code?: string;
        message?: string;
        details?: unknown;
      };
      message?: string;
    };
    const status = candidate.statusCode ?? candidate.status ?? candidate.response?.status;
    // Конверт ошибки backend: {error:{code,message,details,requestId}}.
    const envelope = candidate.data?.error;
    return {
      code: envelope?.code ?? candidate.data?.code ?? (status ? `HTTP_${status}` : 'UNKNOWN_ERROR'),
      message: envelope?.message ?? candidate.data?.message ?? candidate.message ?? 'Неизвестная ошибка',
      status,
      details: envelope?.details ?? candidate.data?.details,
    };
  }
  return { code: 'UNKNOWN_ERROR', message: String(error) };
}