import { beforeEach, describe, expect, it } from 'vitest';
import {
  readMyOrders,
  updateMyOrderStatus,
  upsertMyOrder,
} from '../../../app/services/orders/my-orders-registry';
import type { Order } from '../../../app/types/domains/orders';

/** In-memory Storage — мок localStorage для node-окружения Vitest. */
class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
}

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'order-1',
    tenantSlug: 'demo-shaurma',
    number: 1001,
    channel: 'pickup',
    status: 'created',
    paymentStatus: 'pending',
    items: [
      { productId: 'p1', name: 'Шаурма', quantity: 2, unitPrice: 25000, modifiers: [], note: null },
    ],
    subtotal: 50000,
    deliveryFee: 0,
    discount: 0,
    total: 50000,
    currency: 'RUB',
    customerName: 'Гость',
    customerPhone: null,
    deliveryAddress: null,
    promoCode: null,
    note: null,
    courierId: null,
    estimatedReadyAt: null,
    createdAt: '2026-12-13T10:00:00.000Z',
    updatedAt: '2026-12-13T10:00:00.000Z',
    ...overrides,
  };
}

const TENANT = 'demo-shaurma';

beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
});

describe('my-orders-registry', () => {
  it('пустой реестр при отсутствии ключа', () => {
    expect(readMyOrders(TENANT)).toEqual([]);
  });

  it('upsert сохраняет запись и readMyOrders её читает', () => {
    upsertMyOrder(TENANT, makeOrder());
    const records = readMyOrders(TENANT);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      id: 'order-1',
      number: 1001,
      total: 50000,
      status: 'created',
      itemsSummary: 'Шаурма ×2',
    });
  });

  it('реестр per-tenant: другой тенант не видит записи', () => {
    upsertMyOrder(TENANT, makeOrder());
    expect(readMyOrders('costroma-grill')).toEqual([]);
  });

  it('повторный upsert того же id не дублирует, а обновляет и поднимает наверх', () => {
    upsertMyOrder(TENANT, makeOrder({ id: 'a', number: 1 }));
    upsertMyOrder(TENANT, makeOrder({ id: 'b', number: 2 }));
    upsertMyOrder(TENANT, makeOrder({ id: 'a', number: 1, status: 'cooking' }));
    const records = readMyOrders(TENANT);
    expect(records).toHaveLength(2);
    expect(records[0].id).toBe('a');
    expect(records[0].status).toBe('cooking');
  });

  it('updateMyOrderStatus меняет статус записи', () => {
    upsertMyOrder(TENANT, makeOrder());
    updateMyOrderStatus(TENANT, 'order-1', 'completed');
    expect(readMyOrders(TENANT)[0].status).toBe('completed');
  });

  it('updateMyOrderStatus для неизвестного id — no-op', () => {
    upsertMyOrder(TENANT, makeOrder());
    updateMyOrderStatus(TENANT, 'nope', 'cancelled');
    expect(readMyOrders(TENANT)[0].status).toBe('created');
  });

  it('битый JSON очищается', () => {
    globalThis.localStorage.setItem(`sp_my_orders:${TENANT}`, '{не json');
    expect(readMyOrders(TENANT)).toEqual([]);
    expect(globalThis.localStorage.getItem(`sp_my_orders:${TENANT}`)).toBeNull();
  });

  it('не-массив в хранилище удаляется', () => {
    globalThis.localStorage.setItem(`sp_my_orders:${TENANT}`, '{"id":1}');
    expect(readMyOrders(TENANT)).toEqual([]);
    expect(globalThis.localStorage.getItem(`sp_my_orders:${TENANT}`)).toBeNull();
  });

  it('записи с некорректными полями отфильтровываются', () => {
    const valid = {
      id: 'ok',
      number: 1001,
      createdAt: '2026-12-13T10:00:00.000Z',
      total: 50000,
      status: 'created',
      itemsSummary: 'Шаурма ×2',
    };
    globalThis.localStorage.setItem(
      `sp_my_orders:${TENANT}`,
      JSON.stringify([valid, { id: 'x' }]),
    );
    expect(readMyOrders(TENANT)).toHaveLength(1);
  });
});