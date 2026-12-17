/** Mock-репозиторий доставки: курьеры и активные назначения. */

import type { Courier, DeliveryAssignment, DeliveryAssignmentStatus } from '../../../types/domains/delivery';
import { couriers, deliveries } from '../data/couriers';
import { MockNotFoundError, simulateLatency } from '../mockMode';

export const deliveryRepository = {
  async listCouriers(tenantSlug: string): Promise<Courier[]> {
    await simulateLatency(60);
    return couriers.filter((courier) => courier.tenantSlug === tenantSlug);
  },

  async listActive(tenantSlug: string): Promise<DeliveryAssignment[]> {
    await simulateLatency(60);
    return deliveries.filter((delivery) => {
      const courier = couriers.find((item) => item.id === delivery.courierId);
      return courier?.tenantSlug === tenantSlug && delivery.status !== 'delivered';
    });
  },

  async assignCourier(tenantSlug: string, orderId: string, courierId: string): Promise<DeliveryAssignment> {
    await simulateLatency();
    const courier = couriers.find((item) => item.id === courierId && item.tenantSlug === tenantSlug);
    if (!courier) {
      throw new MockNotFoundError(`courier:${courierId}`);
    }
    const existing = deliveries.find((delivery) => delivery.orderId === orderId);
    if (existing) {
      existing.courierId = courierId;
      existing.courierName = courier.name;
      existing.updatedAt = new Date().toISOString();
      courier.status = 'busy';
      return { ...existing };
    }
    const assignment: DeliveryAssignment = {
      id: `dl-${Date.now()}`,
      orderId,
      orderNumber: 0,
      courierId,
      courierName: courier.name,
      address: '—',
      status: 'assigned',
      etaMinutes: 20,
      updatedAt: new Date().toISOString(),
    };
    deliveries.unshift(assignment);
    courier.status = 'busy';
    courier.activeOrders += 1;
    return assignment;
  },

  async updateAssignmentStatus(id: string, status: DeliveryAssignmentStatus): Promise<DeliveryAssignment> {
    await simulateLatency();
    const delivery = deliveries.find((item) => item.id === id);
    if (!delivery) {
      throw new MockNotFoundError(`delivery:${id}`);
    }
    delivery.status = status;
    delivery.updatedAt = new Date().toISOString();
    return { ...delivery };
  },

  /** Ручная коррекция рейтинга курьера (in-memory): value 0.0–5.0 или null (сброс). */
  async setCourierRating(tenantSlug: string, courierId: string, value: number | null): Promise<Courier> {
    await simulateLatency();
    const courier = couriers.find((item) => item.id === courierId && item.tenantSlug === tenantSlug);
    if (!courier) {
      throw new MockNotFoundError(`courier:${courierId}`);
    }
    courier.ratingOverride = value;
    courier.rating = value ?? courier.rating;
    return { ...courier };
  },
};