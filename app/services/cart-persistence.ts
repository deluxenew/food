/**
 * Персистентность корзины по тенантам (localStorage).
 * Чистые функции без Nuxt-зависимостей — покрыты юнит-тестами.
 *
 * Ключ per-tenant: 'cart:v1:<tenantSlug>' (для отсутствующего тенанта —
 * 'cart:v1:__none__'). Старый общий ключ 'cart:v1' мигрируется один раз.
 */

import type { CartItem, OrderChannel } from '../types/domains/orders';
import type { MoneyCents } from '../types/common';

export const CART_KEY_PREFIX = 'cart:v1';
/** Псевдоним-тенанта для случая «тенант ещё не выбран». */
const NONE_TENANT = '__none__';
/** Исторический общий ключ (до разделения по тенантам). */
const LEGACY_KEY = 'cart:v1';

export interface PersistedCartState {
  items: CartItem[];
  channel: OrderChannel;
  promoCode: string | null;
  promoRate: number;
  /** Серверная скидка промокода; в записях старых версий может отсутствовать. */
  promoDiscount?: MoneyCents | null;
  deliveryFee: MoneyCents;
}

/** Ключ хранилища корзины для конкретного тенанта. */
export function cartStorageKey(slug: string | null): string {
  return `${CART_KEY_PREFIX}:${slug ?? NONE_TENANT}`;
}

/** Валидация сохранённого состояния корзины (защита от мусора в localStorage). */
export function isPersistedCartState(value: unknown): value is PersistedCartState {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as PersistedCartState;
  return (
    Array.isArray(candidate.items) &&
    (candidate.channel === 'pickup' || candidate.channel === 'delivery') &&
    typeof candidate.promoRate === 'number' &&
    typeof candidate.deliveryFee === 'number'
  );
}

/** Читает корзину тенанта; битые записи удаляет. Возвращает null, если записи нет. */
export function readCart(storage: Storage, slug: string | null): PersistedCartState | null {
  const key = cartStorageKey(slug);
  const raw = storage.getItem(key);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPersistedCartState(parsed)) {
      storage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    storage.removeItem(key);
    return null;
  }
}

/** Сохраняет корзину тенанта (localStorage может быть недоступен — глотаем). */
export function writeCart(storage: Storage, slug: string | null, state: PersistedCartState): void {
  try {
    storage.setItem(cartStorageKey(slug), JSON.stringify(state));
  } catch {
    // localStorage недоступен (quota/private mode) — не ломаем UX.
  }
}

/**
 * Миграция старого общего ключа 'cart:v1' ({tenantSlug, state}) → per-tenant ключ.
 * Старый ключ удаляется в любом случае (битая запись тоже).
 */
export function migrateLegacyCart(storage: Storage): void {
  let raw: string | null;
  try {
    raw = storage.getItem(LEGACY_KEY);
  } catch {
    return;
  }
  if (raw === null) return;
  storage.removeItem(LEGACY_KEY);
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return;
    const candidate = parsed as { tenantSlug?: unknown; state?: unknown };
    if (!isPersistedCartState(candidate.state)) return;
    const slug = typeof candidate.tenantSlug === 'string' && candidate.tenantSlug ? candidate.tenantSlug : null;
    writeCart(storage, slug, candidate.state);
  } catch {
    // Битая старая запись — просто удалена выше.
  }
}

/**
 * Переключение тенанта: сохраняет текущее состояние под СТАРЫМ ключом,
 * возвращает состояние НОВОГО тенанта (null — сохранённого нет, чистим корзину).
 */
export function switchTenantCart(
  storage: Storage,
  fromSlug: string | null,
  toSlug: string | null,
  current: PersistedCartState,
): PersistedCartState | null {
  writeCart(storage, fromSlug, current);
  return readCart(storage, toSlug);
}
