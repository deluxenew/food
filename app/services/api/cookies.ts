/**
 * Cookie-константы и хелперы сессии/тенанта.
 * Вынесены из http.ts, чтобы interceptors.ts мог работать с cookies без
 * цикличной зависимости на http.ts, а stores/plugins имели единую точку.
 *
 * Хранение разделено так, чтобы истечение access-токена не роняло сессию:
 *  - sp_session: accessToken + expiresAt, maxAge = TTL access-токена (15 мин);
 *  - sp_refresh: refreshToken + user, maxAge = 7 дней (долгоживущая часть).
 * user живёт в sp_refresh: когда sp_session истекает (15 мин) и cookie
 * исчезает, readSessionCookie по sp_refresh всё равно отдаёт сессию
 * (accessToken пустой) — refresh прозрачно выдаёт новый access, пользователь
 * не теряет данные профиля/роли.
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

/** Тело sp_session: только access-часть (user и refresh — в sp_refresh). */
interface SessionCookieBody {
  accessToken: string;
  expiresAt: string;
}

/** Тело sp_refresh: refresh-токен + user (переживает истечение sp_session). */
interface RefreshCookieBody {
  refreshToken: string;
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
 * Читает сессию из cookie (SSR + client). Сессия ЖИВА, пока есть sp_refresh:
 * при истёкшем sp_session accessToken возвращается пустым (refresh выдаст новый).
 * Null — если нет ни одной cookie или в sp_refresh нет токена/user.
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
    const refreshToken = refreshBody?.refreshToken;
    if (!refreshToken || !refreshBody?.user) return null;
    return {
      // sp_session мог истечь (maxAge 15 мин) — access пустой, refresh жив.
      accessToken: body?.accessToken ?? '',
      refreshToken,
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
  const refreshBody: RefreshCookieBody | null = session
    ? { refreshToken: session.refreshToken, user: session.user }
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
