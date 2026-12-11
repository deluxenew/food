/** Интерсепторы/обработка ошибок API. */

import type { ApiError } from '../../types/common';
import type { AuthSession } from '../../types/domains/auth';

export function isUnauthorized(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const status = (error as { statusCode?: number }).statusCode;
    return status === 401 || status === 403;
  }
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as { status?: number }).status;
    return status === 401 || status === 403;
  }
  return false;
}

/**
 * PLACEHOLDER refresh token.
 * Когда backend будет готов: POST /auth/refresh с refreshToken,
 * сохранить новую сессию и вернуть её. Сейчас возвращаем null —
 * http.ts тогда пробросит нормализованную 401-ошибку.
 */
export async function refreshAccessToken(_refreshToken: string): Promise<AuthSession | null> {
  return null;
}

/** Нормализует ошибку $fetch в единый ApiError. */
export function toApiError(error: unknown): ApiError {
  if (typeof error === 'object' && error !== null) {
    const candidate = error as {
      statusCode?: number;
      status?: number;
      data?: { code?: string; message?: string; details?: unknown };
      message?: string;
    };
    const status = candidate.statusCode ?? candidate.status;
    return {
      code: candidate.data?.code ?? (status ? `HTTP_${status}` : 'UNKNOWN_ERROR'),
      message: candidate.data?.message ?? candidate.message ?? 'Неизвестная ошибка',
      status,
      details: candidate.data?.details,
    };
  }
  return { code: 'UNKNOWN_ERROR', message: String(error) };
}