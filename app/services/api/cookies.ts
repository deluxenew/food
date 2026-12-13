/**
 * Cookie-константы и хелперы сессии/тенанта.
 * Вынесены из http.ts, чтобы interceptors.ts мог работать с cookies без
 * цикличной зависимости на http.ts, а stores/plugins имели единую точку.
 *
 * Хранение разделено:
 *  - sp_session: accessToken + user + expiresAt, maxAge = TTL access-токена (15 мин);
 *  - sp_refresh: refreshToken, maxAge = 7 дней.
 * Наружный интерфейс AuthSession не изменился — собираем/разбираем две cookie.
 *
 * Ограничение: cookie не httpOnly (SSR/Nuxt читает их сам), refresh-токен
 * доступен JS. Полный фикс — httpOnly refresh-cookie через backend/BFF
 * (отдельная задача backend), см. docs/security.md.
 */

import type { AuthSession, AuthUser } from '../../types/domains/auth';

export const SESSION_COOKIE = 'sp_session';
export const REFRESH_COOKIE = 'sp_refresh';
export const TENANT_COOKIE = 'sp_tenant_slug';

/** TTL access-токена (совпадает с backend: 15 минут). */
const ACCESS_MAX_AGE = 60 * 15;
/** Максимальная жизнь refresh-токена (7 дней). */
const REFRESH_MAX_AGE = 60 * 60 * 24 * 7;

/** Тело sp_session (без refresh-токена). */
interface SessionCookieBody {
  accessToken: string;
  user: AuthUser;
  expiresAt: string;
}

/**
 * Общие опции cookie: sameSite=lax, path=/, secure только в production
 * (в dev по http secure не ставим — иначе сессия не работает).
 */
function baseCookieOptions(): { sameSite: 'lax'; path: '/'; secure: boolean } {
  return {
    sameSite: 'lax',
    path: '/',
    secure: import.meta.env.PROD,
  };
}

/** Читает сессию из cookie (SSR + client). Возвращает null при недоступности. */
export function readSessionCookie(): AuthSession | null {
  try {
    const body = useCookie<SessionCookieBody | null>(SESSION_COOKIE, {
      default: () => null,
      ...baseCookieOptions(),
    }).value;
    const refreshToken = useCookie<string | null>(REFRESH_COOKIE, {
      default: () => null,
      ...baseCookieOptions(),
    }).value;
    if (!body?.accessToken || !refreshToken) return null;
    return {
      accessToken: body.accessToken,
      refreshToken,
      user: body.user,
      expiresAt: body.expiresAt,
    };
  } catch {
    return null;
  }
}

/** Записывает/очищает cookie-сессию (session=null → удаление обеих cookie). */
export function writeSessionCookie(session: AuthSession | null): void {
  const body: SessionCookieBody | null = session
    ? { accessToken: session.accessToken, user: session.user, expiresAt: session.expiresAt }
    : null;
  useCookie<SessionCookieBody | null>(SESSION_COOKIE, {
    default: () => null,
    maxAge: session ? ACCESS_MAX_AGE : 0,
    ...baseCookieOptions(),
  }).value = body;
  useCookie<string | null>(REFRESH_COOKIE, {
    default: () => null,
    maxAge: session ? REFRESH_MAX_AGE : 0,
    ...baseCookieOptions(),
  }).value = session?.refreshToken ?? null;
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
