import { describe, expect, it } from 'vitest';
import { canCancelByCustomer, cancelInputError } from '../../../app/utils/order-cancel';
import type { Order } from '../../../app/types/domains/orders';

/** R1.5b: чистые правила отмены (зеркало backend R1.5a). */
const NOW = new Date('2026-12-18T12:00:00.000Z');
const base = (status: Order['status'], createdAt = '2026-12-18T11:59:00.000Z'): Order => ({
  id: 'ord-1',
  tenantSlug: 'demo-shaurma',
  number: 1001,
  channel: 'pickup',
  status,
  paymentStatus: 'paid',
  items: [],
  subtotal: 100,
  deliveryFee: 0,
  discount: 0,
  total: 100,
  currency: 'RUB',
  customerName: null,
  customerPhone: null,
  deliveryAddress: null,
  promoCode: null,
  note: null,
  courierId: null,
  estimatedReadyAt: null,
  createdAt,
  updatedAt: createdAt,
});

describe('canCancelByCustomer (R1.5b)', () => {
  it('created/accepted в окне 5 мин — можно', () => {
    expect(canCancelByCustomer(base('created'), { now: NOW })).toBe(true);
    expect(canCancelByCustomer(base('accepted'), { now: NOW })).toBe(true);
  });

  it('cooking/ready/completed/cancelled — нельзя', () => {
    for (const status of ['cooking', 'ready', 'delivering', 'completed', 'cancelled'] as const) {
      expect(canCancelByCustomer(base(status), { now: NOW })).toBe(false);
    }
  });

  it('старше окна — нельзя; настраиваемое окно работает', () => {
    const old = base('created', '2026-12-18T11:50:00.000Z');
    expect(canCancelByCustomer(old, { now: NOW })).toBe(false);
    expect(canCancelByCustomer(old, { now: NOW, windowMin: 15 })).toBe(true);
  });
});

describe('cancelInputError (R1.5b)', () => {
  it('причина 1–200 и совпадение версии', () => {
    expect(cancelInputError('Передумал', 1, 1)).toBeNull();
    expect(cancelInputError('  ', 1, 1)).toMatch(/Причина/);
    expect(cancelInputError('x'.repeat(201), 1, 1)).toMatch(/Причина/);
    expect(cancelInputError('Ок', 2, 1)).toMatch(/изменён/);
  });
});
