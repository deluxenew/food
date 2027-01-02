/** Интерсепторы/обработка ошибок реального API. */

import type { ApiError } from '../../types/common';
import type { AuthSession } from '../../types/domains/auth';
import { readSessionCookie, writeSessionCookie } from './cookies';
import { DEFAULT_ACCESS_TTL_SECONDS } from './mappers';
import { isMockMode } from '../mock/mockMode';
import { authRepository } from '../mock/repositories/authRepository';

/**
 * T14.8: expiresAt строится из `data.expiresIn` backend (секунды).
 * Фолбэк DEFAULT_ACCESS_TTL_SECONDS (900) — дефолт backend JWT_ACCESS_TTL='15m',
 * на случай отсутствия поля у старого backend.
 */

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
 * In-flight lock: если несколько запросов получили 401 одновременно, refresh
 * выполняется один раз, остальные переиспользуют тот же промис. F6: lock
 * ключуется по токену (mock-режим) либо cookie-ключом (real: токен невидим
 * JS) — параллельные 401 со СМЕНОЙ сессии не делят чужой промис.
 */
/** Ключ lock'а для cookie-refresh (real-режим: токена в JS нет). */
const COOKIE_REFRESH_KEY = '__cookie__';

let inFlightRefresh: { token: string; promise: Promise<AuthSession | null> } | null = null;

/**
 * Refresh access-токена (S3: cookie-основанный).
 * Real-режим: backend refresh-токен живёт в httpOnly-cookie `refresh_token` —
 * JS его НЕ знает, POST /auth/refresh уходит БЕЗ тела, токен прикладывает
 * браузер (credentials: 'include'). Аргумент refreshToken — только mock-режим
 * (мок-реестр ключуется по токену) либо легаси-cookie старой сессии.
 * Только client (refresh на SSR загрязнит cookies между запросами). user
 * берётся из сессии (sp_refresh переживает истечение sp_session); без user
 * refresh не выполняется. Null при неудаче.
 */
export function refreshAccessToken(refreshToken?: string): Promise<AuthSession | null> {
  const key = refreshToken || COOKIE_REFRESH_KEY;
  if (inFlightRefresh && inFlightRefresh.token === key) return inFlightRefresh.promise;
  const promise = doRefresh(refreshToken).finally(() => {
    if (inFlightRefresh?.promise === promise) inFlightRefresh = null;
  });
  inFlightRefresh = { token: key, promise };
  return promise;
}

async function doRefresh(refreshToken?: string): Promise<AuthSession | null> {
  // Refresh запрещён на сервере: cookie-сессия общая для SSR-запросов.
  if (!import.meta.client) return null;

  const session = readSessionCookie();

  // Mock-режим: refresh из мок-репозитория (реестр sessionStorage по токену).
  if (isMockMode()) {
    const token = session?.refreshToken || refreshToken;
    if (!token) return null;
    try {
      const next = await authRepository.refresh(token);
      writeSessionCookie(next);
      return next;
    } catch {
      return null;
    }
  }

  // Real-режим: refresh-токен у backend в httpOnly-cookie — тела запроса нет.
  // user — из sp_refresh (там он живёт 7 дней); без него сессия невосстановима.
  const user = session?.user;
  if (!user) return null;

  const config = useRuntimeConfig();
  try {
    const body = await $fetch<{ data?: { accessToken?: string; refreshToken?: string; expiresIn?: number } }>(
      `${config.public.apiBaseUrl}/auth/refresh`,
      {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          // S3: CSRF-защита cookie-эндпоинта /auth/refresh (обязательный заголовок).
          'X-Requested-With': 'XMLHttpRequest',
        },
      },
    );
    const tokens = body?.data;
    if (!tokens?.accessToken) return null;
    const ttlSeconds = tokens.expiresIn && tokens.expiresIn > 0 ? tokens.expiresIn : DEFAULT_ACCESS_TTL_SECONDS;
    const next: AuthSession = {
      accessToken: tokens.accessToken,
      // Real-backend токен не отдаёт (httpOnly-cookie) — поле отсутствует.
      refreshToken: tokens.refreshToken ?? session?.refreshToken,
      user,
      expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
    };
    writeSessionCookie(next);
    return next;
  } catch {
    return null;
  }
}

/**
 * Нормализует ошибку $fetch в единый ApiError (backend-конверт {error:{...}}).
 * Возвращает экземпляр Error с полями code/status/details: сторы получают
 * читаемое сообщение backend через `instanceof Error ? error.message`, а
 * duck-typing-потребители (readStatus, profile-validation) сохраняют поля.
 */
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
    let message = envelope?.message ?? candidate.data?.message ?? candidate.message ?? 'Неизвестная ошибка';
    // 403 от guard'ов Nest приходит английским дефолтом («Forbidden resource») —
    // показываем пользователю читаемую русскую причину.
    if (status === 403 && /^[A-Za-z]/.test(message)) {
      message = 'Недостаточно прав для выполнения действия';
    }
    return Object.assign(new Error(message), {
      code: envelope?.code ?? candidate.data?.code ?? (status ? `HTTP_${status}` : 'UNKNOWN_ERROR'),
      status,
      details: envelope?.details ?? candidate.data?.details,
    });
  }
  return Object.assign(new Error(String(error)), { code: 'UNKNOWN_ERROR' });
}