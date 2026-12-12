/**
 * Cookie-константы и хелперы сессии/тенанта.
 * Вынесены из http.ts, чтобы interceptors.ts мог работать с cookies без
 * цикличной зависимости на http.ts, а stores/plugins имели единую точку.
 */

import type { AuthSession } from '../../types/domains/auth';

export const SESSION_COOKIE = 'sp_session';
export const TENANT_COOKIE = 'sp_tenant_slug';

/** Максимальная жизнь cookie-сессии (7 дней). */
const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

/** Читает сессию из cookie (SSR + client). Возвращает null при недоступности. */
export function readSessionCookie(): AuthSession | null {
  try {
    return useCookie<AuthSession | null>(SESSION_COOKIE, {
      default: () => null,
      maxAge: SESSION_MAX_AGE,
      sameSite: 'lax',
    }).value;
  } catch {
    return null;
  }
}

/** Записывает/очищает cookie-сессию (session=null → удаление). */
export function writeSessionCookie(session: AuthSession | null): void {
  useCookie<AuthSession | null>(SESSION_COOKIE, {
    default: () => null,
    maxAge: session ? SESSION_MAX_AGE : 0,
    sameSite: 'lax',
  }).value = session;
}

/** Читает tenant-slug из cookie. */
export function readTenantCookie(): string | null {
  try {
    return useCookie<string | null>(TENANT_COOKIE, { default: () => null }).value;
  } catch {
    return null;
  }
}

/** Записывает/очищает cookie tenant-slug. */
export function writeTenantCookie(slug: string | null): void {
  useCookie<string | null>(TENANT_COOKIE, { default: () => null }).value = slug;
}