/**
 * Расширенный поиск Iconify (O3) — только для админ-пикера и только при
 * isMockMode() === false. Витрина и мок-режим этот модуль НЕ импортируют.
 *
 * Публичный бесплатный API: https://api.iconify.design (search + SVG).
 * Опционально можно заменить base URL на self-hosted инстанс Iconify API.
 */

export const ICONIFY_API_BASE = 'https://api.iconify.design';
export const ICONIFY_SEARCH_URL = `${ICONIFY_API_BASE}/search`;
/** Наборы для расширенного поиска (заданы контрактом O3). */
export const SEARCH_PREFIXES = ['fluent-emoji', 'fluent-emoji-flat', 'noto'] as const;
export const SEARCH_LIMIT = 64;
/** Debounce расширенного поиска (локальный поиск остаётся 200 мс). */
export const SEARCH_DEBOUNCE_MS = 300;

/** `prefix:name` — тот же формат, что хранится в поле icon и валидирует backend. */
const ICON_NAME_SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function splitIconName(fullName: string): [string, string] | null {
  const parts = fullName.split(':');
  if (parts.length !== 2) return null;
  const [prefix, name] = parts as [string, string];
  return ICON_NAME_SEGMENT.test(prefix) && ICON_NAME_SEGMENT.test(name) ? [prefix, name] : null;
}

/** URL.searchParams кодирует запятые — здесь они оставлены как в контракте. */
export function buildIconSearchUrl(query: string): string {
  return `${ICONIFY_SEARCH_URL}?query=${encodeURIComponent(query.trim())}&prefixes=${SEARCH_PREFIXES.join(',')}&limit=${SEARCH_LIMIT}`;
}

/** Превью иконки в <img> — SVG с публичного API; null для невалидного имени. */
export function buildIconSvgUrl(fullName: string): string | null {
  const parts = splitIconName(fullName);
  return parts ? `${ICONIFY_API_BASE}/${parts[0]}/${parts[1]}.svg` : null;
}

/** Ответ POST/GET search: `{ icons: string[], total, collections }` → имена. */
export function parseSearchIcons(data: unknown): string[] {
  if (typeof data !== 'object' || data === null) return [];
  const icons = (data as { icons?: unknown }).icons;
  if (!Array.isArray(icons)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of icons) {
    if (typeof item !== 'string' || !splitIconName(item)) continue;
    if (seen.has(item)) continue;
    seen.add(item);
    result.push(item);
    if (result.length >= SEARCH_LIMIT) break;
  }
  return result;
}

/** AbortError от fetch (отмена предыдущего запроса) — не ошибка для UI. */
export function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { name?: string }).name === 'AbortError'
  );
}
