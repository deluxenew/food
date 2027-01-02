/** Mock-репозиторий доставки: курьеры и активные назначения. */

import type {
  Courier,
  CourierApproval,
  CourierDecisionAction,
  CourierLocation,
  DeliveryAssignment,
  DeliveryAssignmentStatus,
} from '../../../types/domains/delivery';
import { couriers, deliveries } from '../data/couriers';
import { courierLocationStore } from '../data/courier-locations';
import { MockApiError, MockNotFoundError, simulateLatency } from '../mockMode';

export const deliveryRepository = {
  /** K1: фильтр допуска (?approval=) — паритет backend `listCouriers(tenant, approval)`. */
  async listCouriers(tenantSlug: string, approval?: CourierApproval): Promise<Courier[]> {
    await simulateLatency(60);
    return couriers
      .filter((courier) => courier.tenantSlug === tenantSlug && (!approval || courier.approval === approval))
      .map((courier) => ({ ...courier }));
  },

  /**
   * K1: решение владельца по допуску — зеркало backend `decideCourier`:
   * reject/block требуют причину (422); 409 при недопустимом переходе; 404 —
   * курьер не найден. `blockedReason` — последняя причина решения.
   */
  async decideCourier(
    tenantSlug: string,
    courierId: string,
    action: CourierDecisionAction,
    reason?: string,
  ): Promise<Courier> {
    await simulateLatency();
    const courier = couriers.find((item) => item.id === courierId && item.tenantSlug === tenantSlug);
    if (!courier) {
      throw new MockNotFoundError(`courier:${courierId}`);
    }
    const trimmed = reason?.trim() ?? '';
    if ((action === 'reject' || action === 'block') && !trimmed) {
      throw new MockApiError(422, 'Причина обязательна для отказа или блокировки');
    }

    if (action === 'approve') {
      if (courier.approval === 'blocked') {
        throw new MockApiError(409, 'Курьер заблокирован: сначала выполните разблокировку');
      }
      if (courier.approval === 'approved') {
        throw new MockApiError(409, 'Курьер уже допущен');
      }
      courier.approval = 'approved';
      courier.approvedAt = new Date().toISOString();
      courier.blockedReason = null;
    } else if (action === 'reject') {
      if (courier.approval !== 'pending') {
        throw new MockApiError(409, 'Отклонить можно только заявку в статусе PENDING');
      }
      courier.approval = 'rejected';
      courier.blockedReason = trimmed || null;
    } else if (action === 'block') {
      if (courier.approval === 'blocked') {
        throw new MockApiError(409, 'Курьер уже заблокирован');
      }
      courier.approval = 'blocked';
      courier.blockedReason = trimmed || null;
    } else {
      if (courier.approval !== 'blocked') {
        throw new MockApiError(409, 'Разблокировать можно только заблокированного курьера');
      }
      courier.approval = 'approved';
      courier.blockedReason = null;
    }
    return { ...courier };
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

  /**
   * R1.1d: последняя позиция курьера для клиента. Опубликованная точка
   * перекрывает демо-точку заказа `ord-4` (доставка уже в пути).
   */
  async getCourierLocation(orderId: string): Promise<CourierLocation | null> {
    await simulateLatency(60);
    const published = courierLocationStore.get(orderId);
    if (published) return { ...published };
    if (orderId === 'ord-4') {
      return {
        orderId,
        lat: 55.751,
        lon: 37.601,
        recordedAt: new Date(Date.now() - 90_000).toISOString(),
      };
    }
    return null;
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