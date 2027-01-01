import { describe, expect, it } from 'vitest';
import { toCreateOrderBody } from '../../../app/services/api/mappers';
import type { CheckoutRequest } from '../../../app/types/domains/orders';

/**
 * Тело POST /orders: предзаказ (scheduledAt), QR-стол (tableId/tableLabel)
 * и координаты адреса из геоподсказки. Пустые/blank значения в тело не
 * кладём — backend zod их отверг бы.
 */

describe('toCreateOrderBody: scheduledAt / стол / координаты', () => {
  it('предзаказ и QR-стол доезжают до тела заказа', () => {
    const checkout: CheckoutRequest = {
      channel: 'pickup',
      scheduledAt: '2026-12-13T11:30:00.000Z',
      tableId: 'tbl-1',
      tableLabel: 'Стол 7',
    };

    const body = toCreateOrderBody([], checkout);

    expect(body.scheduledAt).toBe('2026-12-13T11:30:00.000Z');
    expect(body.tableId).toBe('tbl-1');
    expect(body.tableLabel).toBe('Стол 7');
  });

  it('пустые строки scheduledAt/tableId/tableLabel в тело не попадают', () => {
    const checkout: CheckoutRequest = {
      channel: 'pickup',
      scheduledAt: '',
      tableId: '',
      tableLabel: '  ',
    };

    const body = toCreateOrderBody([], checkout);

    expect(body.scheduledAt).toBeUndefined();
    expect(body.tableId).toBeUndefined();
    expect(body.tableLabel).toBeUndefined();
  });

  it('координаты добавляются к адресу только при геоподсказке', () => {
    const withCoords: CheckoutRequest = {
      channel: 'delivery',
      deliveryAddress: 'Москва, Тверская, 1',
      deliveryLat: 55.76,
      deliveryLon: 37.61,
    };
    expect(toCreateOrderBody([], withCoords).deliveryAddress).toEqual({
      text: 'Москва, Тверская, 1',
      lat: 55.76,
      lon: 37.61,
    });

    const textOnly: CheckoutRequest = {
      channel: 'delivery',
      deliveryAddress: 'ул. Ленина, 1',
    };
    expect(toCreateOrderBody([], textOnly).deliveryAddress).toEqual({ text: 'ул. Ленина, 1' });
  });

  it('самовывоз: адрес (и координаты) в тело не кладутся', () => {
    const pickup: CheckoutRequest = {
      channel: 'pickup',
      deliveryAddress: 'ул. Ленина, 1',
      deliveryLat: 55.75,
      deliveryLon: 37.61,
    };
    expect(toCreateOrderBody([], pickup).deliveryAddress).toBeUndefined();
  });

  it('без новых полей тело не меняется (обратная совместимость)', () => {
    const body = toCreateOrderBody([], { channel: 'pickup' });
    expect(body.scheduledAt).toBeUndefined();
    expect(body.tableId).toBeUndefined();
    expect(body.tableLabel).toBeUndefined();
    expect(body.orderType).toBe('TAKEAWAY');
  });
});