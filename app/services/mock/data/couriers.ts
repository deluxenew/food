/** Mock-курьеры и активные доставки. */

import type { Courier, DeliveryAssignment } from '../../../types/domains/delivery';

const now = Date.now();
const minutes = (m: number) => new Date(now - m * 60_000).toISOString();

export const couriers: Courier[] = [
  { id: 'cr-1', tenantSlug: 'demo-shaurma', name: 'Алексей', phone: '+79001110011', status: 'busy', activeOrders: 1, rating: 4.8, ratingCount: 12, ratingOverride: null },
  { id: 'cr-2', tenantSlug: 'demo-shaurma', name: 'Дмитрий', phone: '+79001110022', status: 'busy', activeOrders: 1, rating: 4.6, ratingCount: 9, ratingOverride: null },
  { id: 'cr-3', tenantSlug: 'demo-shaurma', name: 'Егор', phone: '+79001110033', status: 'free', activeOrders: 0, rating: 4.9, ratingCount: 21, ratingOverride: null },
  { id: 'cr-4', tenantSlug: 'costroma-grill', name: 'Максим', phone: '+79001110044', status: 'offline', activeOrders: 0, rating: 4.5, ratingCount: 6, ratingOverride: null },
];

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