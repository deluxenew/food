/**
 * Cookie-константы и хелперы сессии/тенанта.
 * Вынесены из http.ts, чтобы interceptors.ts мог работать с cookies без
 * цикличной зависимости на http.ts, а stores/plugins имели единую точку.
 *
 * Хранение разделено так, чтобы истечение access-токена не роняло сессию:
 *  - sp_session: accessToken + expiresAt, maxAge = TTL access-токена (15 мин);
 *  - sp_refresh: user (+ refreshToken ТОЛЬКО в mock-режиме), maxAge = 7 дней.
 * user живёт в sp_refresh: когда sp_session истекает (15 мин) и cookie
 * исчезает, readSessionCookie по sp_refresh всё равно отдаёт сессию
 * (accessToken пустой) — refresh прозрачно выдаёт новый access, пользователь
 * не теряет данные профиля/роли.
 *
 * S3: в real-режиме refresh-токен НЕ хранится в JS-доступных cookie — его
 * выдаёт backend httpOnly-cookie `refresh_token` (SameSite=Lax, Secure в prod);
 * фронтенд refresh делает POST /auth/refresh с credentials: 'include', не зная
 * токена. В mock-режиме токен остаётся в сессии/cookie (мок-реестр ротации,
 * demo-данные — не граница безопасности).
 */

import type { AuthSession, AuthUser } from '../../types/domains/auth';

export const SESSION_COOKIE = 'sp_session';
export const REFRESH_COOKIE = 'sp_refresh';
export const TENANT_COOKIE = 'sp_tenant_slug';

/** TTL access-токена (совпадает с backend: 15 минут). */
const ACCESS_MAX_AGE = 60 * 15;
/** Максимальная жизнь refresh-токена (7 дней). */
const REFRESH_MAX_AGE = 60 * 60 * 24 * 7;

/** Тело sp_session: только access-часть (user и refresh — в sp_refresh). */
interface SessionCookieBody {
  accessToken: string;
  expiresAt: string;
}

/** Тело sp_refresh: user (+ refreshToken только в mock-режиме, S3). */
interface RefreshCookieBody {
  refreshToken?: string;
  user: AuthUser;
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

/**
 * Читает сессию из cookie (SSR + client). Сессия ЖИВА, пока есть sp_refresh
 * с user: при истёкшем sp_session accessToken возвращается пустым (refresh
 * выдаст новый). Null — если нет sp_refresh или в нём нет user.
 * refreshToken present только в mock-режиме (real: httpOnly-cookie backend).
 */
export function readSessionCookie(): AuthSession | null {
  try {
    const body = useCookie<SessionCookieBody | null>(SESSION_COOKIE, {
      default: () => null,
      ...baseCookieOptions(),
    }).value;
    const refreshBody = useCookie<RefreshCookieBody | null>(REFRESH_COOKIE, {
      default: () => null,
      ...baseCookieOptions(),
    }).value;
    if (!refreshBody?.user) return null;
    return {
      // sp_session мог истечь (maxAge 15 мин) — access пустой, refresh жив.
      accessToken: body?.accessToken ?? '',
      refreshToken: refreshBody.refreshToken,
      user: refreshBody.user,
      expiresAt: body?.expiresAt ?? '',
    };
  } catch {
    return null;
  }
}

/** Записывает/очищает cookie-сессию (session=null → удаление обеих cookie). */
export function writeSessionCookie(session: AuthSession | null): void {
  const sessionBody: SessionCookieBody | null = session
    ? { accessToken: session.accessToken, expiresAt: session.expiresAt }
    : null;
  // S3: refreshToken пишем только если он есть в сессии (mock-режим);
  // real-сессия токена не имеет — httpOnly-cookie ставит backend.
  const refreshBody: RefreshCookieBody | null = session
    ? { user: session.user, ...(session.refreshToken ? { refreshToken: session.refreshToken } : {}) }
    : null;
  useCookie<SessionCookieBody | null>(SESSION_COOKIE, {
    default: () => null,
    maxAge: session ? ACCESS_MAX_AGE : 0,
    ...baseCookieOptions(),
  }).value = sessionBody;
  useCookie<RefreshCookieBody | null>(REFRESH_COOKIE, {
    default: () => null,
    maxAge: session ? REFRESH_MAX_AGE : 0,
    ...baseCookieOptions(),
  }).value = refreshBody;
}

/**
 * Читает tenant-slug из cookie. Без `default`: на SSR useCookie с default
 * выставлял бы `Set-Cookie: sp_tenant_slug=null`, а следом loadBySlug —
 * `sp_tenant_slug=demo-shaurma` → NUXT_E7006 (перезапись cookie в одном SSR).
 */
export function readTenantCookie(): string | null {
  try {
    return useCookie<string | null>(TENANT_COOKIE).value ?? null;
  } catch {
    return null;
  }
}

/** Записывает/очищает cookie tenant-slug (null → удаление cookie). */
export function writeTenantCookie(slug: string | null): void {
  useCookie<string | null>(TENANT_COOKIE).value = slug;
}
