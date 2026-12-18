/** Интерсепторы/обработка ошибок реального API. */

import type { ApiError } from '../../types/common';
import type { AuthSession } from '../../types/domains/auth';
import { readSessionCookie, writeSessionCookie } from './cookies';
import { isMockMode } from '../mock/mockMode';
import { authRepository } from '../mock/repositories/authRepository';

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
 * In-flight lock: если несколько запросов получили 401 одновременно с ОДНИМ
 * refresh-токеном, refresh выполняется один раз, остальные переиспользуют тот
 * же промис. F6: lock ключуется по токену — параллельные 401 с разными
 * токенами (смена сессии) не делят чужой промис.
 */
let inFlightRefresh: { token: string; promise: Promise<AuthSession | null> } | null = null;

/**
 * Реальный refresh: POST /auth/refresh {refreshToken} → {accessToken, refreshToken}.
 * Только client (refresh на SSR загрязнит cookies между запросами). user берётся
 * из сессии (живёт в sp_refresh и переживает истечение sp_session); fake-синтез
 * пустого пользователя убран — без user refresh не выполняется. Null при неудаче.
 */
export function refreshAccessToken(refreshToken: string): Promise<AuthSession | null> {
  if (inFlightRefresh && inFlightRefresh.token === refreshToken) return inFlightRefresh.promise;
  const promise = doRefresh(refreshToken).finally(() => {
    if (inFlightRefresh?.promise === promise) inFlightRefresh = null;
  });
  inFlightRefresh = { token: refreshToken, promise };
  return promise;
}

async function doRefresh(refreshToken: string): Promise<AuthSession | null> {
  // Refresh запрещён на сервере: cookie-сессия общая для SSR-запросов.
  if (!import.meta.client) return null;

  const session = readSessionCookie();
  const token = session?.refreshToken || refreshToken;
  if (!token) return null;

  // Mock-режим: refresh из мок-репозитория (реестр sessionStorage), без сети.
  if (isMockMode()) {
    try {
      const next = await authRepository.refresh(token);
      writeSessionCookie(next);
      return next;
    } catch {
      return null;
    }
  }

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
    // user — из sp_refresh (там он живёт 7 дней); без него сессия невосстановима.
    const user = session?.user;
    if (!user) return null;
    const next: AuthSession = {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken ?? token,
      user,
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
    let message = envelope?.message ?? candidate.data?.message ?? candidate.message ?? 'Неизвестная ошибка';
    // 403 от guard'ов Nest приходит английским дефолтом («Forbidden resource») —
    // показываем пользователю читаемую русскую причину.
    if (status === 403 && /^[A-Za-z]/.test(message)) {
      message = 'Недостаточно прав для выполнения действия';
    }
    return {
      code: envelope?.code ?? candidate.data?.code ?? (status ? `HTTP_${status}` : 'UNKNOWN_ERROR'),
      message,
      status,
      details: envelope?.details ?? candidate.data?.details,
    };
  }
  return { code: 'UNKNOWN_ERROR', message: String(error) };
}