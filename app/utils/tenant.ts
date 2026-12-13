/**
 * Разрешение tenant-slug: subdomain → ?tenant= → default из env.
 * Чистые функции без Nuxt-контекста, чтобы покрывать их юнит-тестами.
 */

export const RESERVED_SUBDOMAINS = new Set([
  'www',
  'app',
  'admin',
  'platform',
  'api',
  'static',
  'cdn',
  'mail',
]);

export type TenantArea = 'client' | 'admin' | 'platform';

export interface TenantResolutionInput {
  hostname: string;
  /** Строка query или объект параметров. */
  query?: string | URLSearchParams | Record<string, string | undefined>;
  defaultTenantSlug?: string;
  /** Тенант аутентифицированного пользователя (побеждает default из env). */
  authenticatedTenantSlug?: string | null;
  /**
   * Зона резолва. 'client' — гость свободен (?tenant= выше сессии);
   * 'admin' — сессионный тенант персонала выше ?tenant= (нельзя открыть чужую админку).
   */
  area?: TenantArea;
}

/** Достаёт subdomain из hostname; null для localhost, IP и зарезервированных поддоменов. */
export function subdomainFromHostname(hostname: string): string | null {
  const host = hostname.split(':')[0]!.trim().toLowerCase();
  if (!host || host === 'localhost' || /^\d+(\.\d+){3}$/.test(host)) {
    return null;
  }
  const labels = host.split('.');
  // domain.tld — без поддомена; a.b.c.tld — поддомен a.b.c
  if (labels.length <= 2) {
    return null;
  }
  const subdomain = labels[0]!;
  if (RESERVED_SUBDOMAINS.has(subdomain)) {
    return null;
  }
  return subdomain;
}

function readTenantFromQuery(query: TenantResolutionInput['query']): string | null {
  if (!query) return null;
  let value: string | undefined;
  if (typeof query === 'string') {
    value = new URLSearchParams(query).get('tenant') ?? undefined;
  } else if (query instanceof URLSearchParams) {
    value = query.get('tenant') ?? undefined;
  } else {
    value = query['tenant'];
  }
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

/**
 * Резолвер. Зона 'client': subdomain → ?tenant= → тенант авторизованного
 * пользователя → default. Зона 'admin': subdomain → тенант авторизованного
 * пользователя → ?tenant= → default — персонал не может переопределить свой
 * тенант query-параметром (иначе UI и публичные данные чужой точки утекают).
 * Каждый кандидат проходит isValidTenantSlug: невалидный отбрасывается
 * (переход к следующему источнику), чтобы мусор не попадал в X-Tenant-Slug.
 */
export function resolveTenantSlug(input: TenantResolutionInput): string | null {
  const fromSubdomain = subdomainFromHostname(input.hostname);
  if (fromSubdomain && isValidTenantSlug(fromSubdomain)) {
    return fromSubdomain;
  }
  const fromQuery = readTenantFromQuery(input.query);
  const validQuery = fromQuery && isValidTenantSlug(fromQuery) ? fromQuery : null;
  const authenticated = input.authenticatedTenantSlug?.trim();
  const authenticatedSlug = authenticated && isValidTenantSlug(authenticated) ? authenticated : null;
  const fallback = input.defaultTenantSlug?.trim();
  const fallbackSlug = fallback && isValidTenantSlug(fallback) ? fallback : null;

  if ((input.area ?? 'client') === 'admin') {
    return authenticatedSlug ?? validQuery ?? fallbackSlug;
  }
  return validQuery ?? authenticatedSlug ?? fallbackSlug;
}

/**
 * Валидный ли slug: 2..63 символа, нижний регистр, цифры и дефисы,
 * без ведущих/замыкающих дефисов. Переносы строк и мусор отбрасываются —
 * slug уходит в заголовок X-Tenant-Slug.
 */
export function isValidTenantSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/.test(slug);
}