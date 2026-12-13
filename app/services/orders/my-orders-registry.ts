/**
 * Мини-реестр заказов клиента (localStorage, per-tenant).
 *
 * Real backend не предоставляет клиентского списка заказов (GET /orders —
 * staff-only; см. TODO GET /orders/my в docs/api-contracts.md), поэтому при
 * создании заказа мы сохраняем мини-запись локально и рендерим её на
 * «Моих заказах», подтягивая актуальный статус через ordersApi.getById
 * (внутри — ретрай с сохранённым гостевым токеном).
 *
 * Чистые функции: хранилище проверяется через typeof localStorage,
 * поэтому модуль тестируется в node-окружении и безопасен на SSR.
 */

import type { MoneyCents } from '../../types/common';
import type { Order, OrderStatus } from '../../types/domains/orders';

const REGISTRY_KEY_PREFIX = 'sp_my_orders:';
/** Ограничение длины реестра на тенант (защита от разрастания localStorage). */
const MAX_RECORDS = 50;

export interface MyOrderRecord {
  id: string;
  number: number;
  createdAt: string;
  /** Итог заказа в копейках на момент записи. */
  total: MoneyCents;
  /** Последним увиденный статус. */
  status: OrderStatus;
  /** Снимок позиций для отображения без сети: «Шаурма ×2, Кола ×1». */
  itemsSummary: string;
}

function storageKey(tenantSlug: string): string {
  return `${REGISTRY_KEY_PREFIX}${tenantSlug}`;
}

function readStorage(): Storage | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** Читает реестр тенанта; битые записи очищает. */
export function readMyOrders(tenantSlug: string): MyOrderRecord[] {
  const storage = readStorage();
  if (!storage) return [];
  const key = storageKey(tenantSlug);
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return [];
  }
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    storage.removeItem(key);
    return [];
  }
  if (!Array.isArray(parsed)) {
    storage.removeItem(key);
    return [];
  }
  return parsed.filter(isRecord);
}

function isRecord(value: unknown): value is MyOrderRecord {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as MyOrderRecord;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.number === 'number' &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.total === 'number' &&
    typeof candidate.status === 'string' &&
    typeof candidate.itemsSummary === 'string'
  );
}

/** Upsert записи о созданном/обновлённом заказе (последний увиденный статус). */
export function upsertMyOrder(tenantSlug: string, order: Order): void {
  const storage = readStorage();
  if (!storage) return;
  const records = readMyOrders(tenantSlug).filter((record) => record.id !== order.id);
  records.unshift({
    id: order.id,
    number: order.number,
    createdAt: order.createdAt,
    total: order.total,
    status: order.status,
    itemsSummary: order.items.map((item) => `${item.name} ×${item.quantity}`).join(', '),
  });
  try {
    storage.setItem(storageKey(tenantSlug), JSON.stringify(records.slice(0, MAX_RECORDS)));
  } catch {
    // localStorage недоступен (quota/private mode) — реестр просто не сохранится.
  }
}

/** Обновляет статус записи (последний увиденный). */
export function updateMyOrderStatus(tenantSlug: string, id: string, status: OrderStatus): void {
  const storage = readStorage();
  if (!storage) return;
  const records = readMyOrders(tenantSlug);
  const record = records.find((entry) => entry.id === id);
  if (!record) return;
  record.status = status;
  try {
    storage.setItem(storageKey(tenantSlug), JSON.stringify(records));
  } catch {
    // Тихий отказ: статус обновится при следующем заходе.
  }
}
