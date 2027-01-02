/** Mock-курьеры и активные доставки. */

import type { Courier, DeliveryAssignment } from '../../../types/domains/delivery';

const now = Date.now();
const minutes = (m: number) => new Date(now - m * 60_000).toISOString();

/** Демо-полигон рабочей зоны (Москва, рядом с зоной доставки тенанта). */
const DEMO_WORK_ZONE: Courier['workZone'] = {
  type: 'Polygon',
  coordinates: [[[37.5, 55.7], [37.62, 55.7], [37.62, 55.78], [37.5, 55.78], [37.5, 55.7]]],
};

export const couriers: Courier[] = [
  {
    id: 'cr-1',
    tenantSlug: 'demo-shaurma',
    name: 'Алексей',
    phone: '+79001110011',
    status: 'busy',
    activeOrders: 1,
    rating: 4.8,
    ratingCount: 12,
    ratingOverride: null,
    approval: 'approved',
    transportType: 'car',
    workReady: true,
    workZone: DEMO_WORK_ZONE,
    zoneUpdatedAt: minutes(120),
    blockedReason: null,
    approvedAt: minutes(60 * 24 * 14),
  },
  {
    id: 'cr-2',
    tenantSlug: 'demo-shaurma',
    name: 'Дмитрий',
    phone: '+79001110022',
    status: 'busy',
    activeOrders: 1,
    rating: 4.6,
    ratingCount: 9,
    ratingOverride: null,
    approval: 'approved',
    transportType: 'bicycle',
    workReady: false,
    workZone: DEMO_WORK_ZONE,
    zoneUpdatedAt: minutes(300),
    blockedReason: null,
    approvedAt: minutes(60 * 24 * 7),
  },
  {
    id: 'cr-3',
    tenantSlug: 'demo-shaurma',
    name: 'Егор',
    phone: '+79001110033',
    status: 'free',
    activeOrders: 0,
    rating: 4.9,
    ratingCount: 21,
    ratingOverride: null,
    approval: 'approved',
    transportType: 'foot',
    workReady: true,
    workZone: null,
    zoneUpdatedAt: null,
    blockedReason: null,
    approvedAt: minutes(60 * 24 * 30),
  },
  {
    id: 'cr-5',
    tenantSlug: 'demo-shaurma',
    name: 'Никита Заявка',
    phone: '+79001110055',
    status: 'offline',
    activeOrders: 0,
    rating: null,
    ratingCount: 0,
    ratingOverride: null,
    // K1: свежая саморегистрация — ждёт решения владельца.
    approval: 'pending',
    transportType: 'bicycle',
    workReady: false,
    workZone: null,
    zoneUpdatedAt: null,
    blockedReason: null,
    approvedAt: null,
  },
  {
    id: 'cr-7',
    tenantSlug: 'demo-shaurma',
    name: 'Ольга Заявка',
    phone: '+79001110077',
    status: 'offline',
    activeOrders: 0,
    rating: null,
    ratingCount: 0,
    ratingOverride: null,
    // K1: вторая заявка — e2e-сценарии approve и reject независимы.
    approval: 'pending',
    transportType: 'foot',
    workReady: false,
    workZone: null,
    zoneUpdatedAt: null,
    blockedReason: null,
    approvedAt: null,
  },
  {
    id: 'cr-6',
    tenantSlug: 'demo-shaurma',
    name: 'Виктор Блок',
    phone: '+79001110066',
    status: 'offline',
    activeOrders: 0,
    rating: 4.2,
    ratingCount: 3,
    ratingOverride: null,
    approval: 'blocked',
    transportType: 'foot',
    workReady: false,
    workZone: null,
    zoneUpdatedAt: null,
    blockedReason: 'Систематические опоздания',
    approvedAt: minutes(60 * 24 * 60),
  },
  {
    id: 'cr-4',
    tenantSlug: 'costroma-grill',
    name: 'Максим',
    phone: '+79001110044',
    status: 'offline',
    activeOrders: 0,
    rating: 4.5,
    ratingCount: 6,
    ratingOverride: null,
    approval: 'approved',
    transportType: 'car',
    workReady: false,
    workZone: null,
    zoneUpdatedAt: null,
    blockedReason: null,
    approvedAt: minutes(60 * 24 * 90),
  },
];

/** Снимок начального состояния — для изоляции тестов mock-решений. */
const initialCouriers: Courier[] = couriers.map((courier) => ({ ...courier }));

/** Возврат фикстур курьеров к начальному состоянию (модуль in-memory — общий). */
export function resetCourierFixtures(): void {
  couriers.splice(0, couriers.length, ...initialCouriers.map((courier) => ({ ...courier })));
}

export const deliveries: DeliveryAssignment[] = [
  {
    id: 'dl-1',
    orderId: 'ord-2',
    orderNumber: 1041,
    courierId: 'cr-1',
    courierName: 'Алексей',
    address: 'ул. Гагарина, 15, кв. 8',
    status: 'assigned',
    etaMinutes: 12,
    updatedAt: minutes(4),
  },
  {
    id: 'dl-2',
    orderId: 'ord-4',
    orderNumber: 1039,
    courierId: 'cr-2',
    courierName: 'Дмитрий',
    address: 'пр. Победы, 3, кв. 42',
    status: 'picked_up',
    etaMinutes: 6,
    updatedAt: minutes(6),
  },
];