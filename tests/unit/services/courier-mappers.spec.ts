import { describe, expect, it } from 'vitest';
import { mapCourierEarnings, mapCourierTask, mapUserRole } from '../../../app/services/api/mappers';
import { resolveStaffLoginTarget } from '../../../app/utils/auth-redirect';
import { hasPermission, loginPathForArea, roleAllowed } from '../../../app/utils/permissions';
import type { BackendCourierEarnings, BackendDeliveryRow } from '../../../app/services/api/backend-types';

/** R1.1b: роль courier в мапперах/правах и маппинг курьерских ответов. */

describe('роль courier (R1.1b)', () => {
  it('COURIER → courier; неизвестная роль → client (как раньше)', () => {
    expect(mapUserRole('COURIER')).toBe('courier');
    expect(mapUserRole('CUSTOMER')).toBe('client');
    expect(mapUserRole('WHATEVER')).toBe('client');
  });

  it('права: только свои доставки/earnings, без tenant-управления', () => {
    expect(roleAllowed('courier', ['courier'])).toBe(true);
    expect(roleAllowed('tenant_owner', ['courier'])).toBe(false);
    expect(hasPermission('courier', 'delivery:read_own')).toBe(true);
    expect(hasPermission('courier', 'delivery:accept')).toBe(true);
    expect(hasPermission('courier', 'delivery:manage')).toBe(false);
    expect(hasPermission('courier', 'tenant:settings')).toBe(false);
  });

  it('login-путь зоны courier и редирект после входа', () => {
    expect(loginPathForArea('courier')).toBe('/courier/login');
    expect(resolveStaffLoginTarget('courier', '/courier')).toBe('/courier');
    expect(resolveStaffLoginTarget('courier', '/admin')).toBe('/courier');
    expect(resolveStaffLoginTarget('courier', '/platform/tenants')).toBe('/courier');
  });
});

describe('mapCourierTask / mapCourierEarnings (R1.1b)', () => {
  const row: BackendDeliveryRow = {
    id: 'd1',
    deliveryId: 'd1',
    orderId: 'o1',
    status: 'ASSIGNED',
    courierId: 'c1',
    courierName: 'Courier Demo',
    customerName: 'Анна',
    customerPhone: '+79001112233',
    amount: '640.00',
    tariff: '200.00',
    fee: '200.00',
    createdAt: '2026-12-18T10:00:00.000Z',
    deliveryAddressText: 'ул. Ленина, 10',
    lat: 55.75,
    lon: 37.61,
    distanceMeters: 1500,
    estimatedMinutes: 12,
    actualMinutes: null,
    deliveryAddress: { lat: 55.75, lon: 37.61, text: 'ул. Ленина, 10' },
    assignedAt: '2026-12-18T10:05:00.000Z',
    pickedUpAt: null,
    deliveredAt: null,
  };

  it('строки денег → копейки, статус lowercase, lat/lon/текст проброшены', () => {
    const task = mapCourierTask(row);
    expect(task).toMatchObject({
      deliveryId: 'd1',
      orderId: 'o1',
      status: 'assigned',
      customerName: 'Анна',
      customerPhone: '+79001112233',
      amount: 64000,
      tariff: 20000,
      addressText: 'ул. Ленина, 10',
      lat: 55.75,
      lon: 37.61,
    });
  });

  it('старый ряд без R1.1a-полей: amount 0, тариф из fee, адрес из jsonb', () => {
    const legacy: BackendDeliveryRow = {
      id: 'd2',
      orderId: 'o2',
      status: 'WAITING',
      courierId: null,
      courierName: null,
      distanceMeters: null,
      estimatedMinutes: null,
      actualMinutes: null,
      fee: '120.00',
      deliveryAddress: { text: 'ул. Старая, 1' },
      assignedAt: null,
      pickedUpAt: null,
      deliveredAt: null,
    };
    const task = mapCourierTask(legacy);
    expect(task.amount).toBe(0);
    expect(task.tariff).toBe(12000);
    expect(task.addressText).toBe('ул. Старая, 1');
    expect(task.status).toBe('waiting');
  });

  it('earnings: строки → копейки', () => {
    const backend: BackendCourierEarnings = {
      deliveriesCount: 3,
      totalTariff: '450.00',
      totalTips: '0.00',
      total: '450.00',
      period: { from: '2026-12-01', to: '2026-12-31' },
    };
    expect(mapCourierEarnings(backend)).toEqual({
      deliveriesCount: 3,
      totalTariff: 45000,
      totalTips: 0,
      total: 45000,
      period: { from: '2026-12-01', to: '2026-12-31' },
    });
  });
});
