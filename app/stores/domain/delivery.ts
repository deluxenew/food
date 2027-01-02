/** Доменный store доставки. */

import { defineStore } from 'pinia';
import { deliveryApi } from '../../services/api/endpoints/delivery';
import type {
  Courier,
  CourierDecisionAction,
  DeliveryAssignment,
  DeliveryAssignmentStatus,
} from '../../types/domains/delivery';

interface DeliveryState {
  couriers: Courier[];
  active: DeliveryAssignment[];
  loading: boolean;
  error: string | null;
}

export const useDeliveryStore = defineStore('delivery', {
  state: (): DeliveryState => ({
    couriers: [],
    active: [],
    loading: false,
    error: null,
  }),

  actions: {
    async load(tenantSlug: string): Promise<void> {
      this.loading = true;
      this.error = null;
      try {
        const [couriers, active] = await Promise.all([
          deliveryApi.listCouriers(tenantSlug),
          deliveryApi.listActive(tenantSlug),
        ]);
        this.couriers = couriers;
        this.active = active;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'DELIVERY_LOAD_FAILED';
      } finally {
        this.loading = false;
      }
    },

    async assignCourier(tenantSlug: string, orderId: string, courierId: string): Promise<DeliveryAssignment | null> {
      try {
        const assignment = await deliveryApi.assignCourier(tenantSlug, orderId, courierId);
        // Задание могло уже быть в списке (WAITING) — заменяем, а не дублируем.
        const index = this.active.findIndex(
          (item) => item.id === assignment.id || item.orderId === assignment.orderId,
        );
        if (index >= 0) this.active[index] = assignment;
        else this.active.unshift(assignment);
        return assignment;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'DELIVERY_ASSIGN_FAILED';
        return null;
      }
    },

    async updateAssignmentStatus(id: string, status: DeliveryAssignmentStatus): Promise<void> {
      const updated = await deliveryApi.updateAssignmentStatus(id, status);
      const index = this.active.findIndex((item) => item.id === id);
      if (index >= 0) this.active[index] = updated;
    },

    /** Ручная коррекция рейтинга курьера (owner): value 0.0–5.0 или null (сброс). */
    async setCourierRating(tenantSlug: string, courierId: string, value: number | null): Promise<Courier | null> {
      try {
        const updated = await deliveryApi.setCourierRating(tenantSlug, courierId, value);
        const index = this.couriers.findIndex((item) => item.id === courierId);
        if (index >= 0) this.couriers[index] = updated;
        return updated;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'COURIER_RATING_FAILED';
        return null;
      }
    },

    /**
     * K1: решение владельца по допуску (approve/reject/block/unblock).
     * При успехе элемент справочника заменяется в сторе; при ошибке стор
     * выставляет error и возвращает null (страница показывает тост).
     */
    async decideCourier(
      tenantSlug: string,
      courierId: string,
      action: CourierDecisionAction,
      reason?: string,
    ): Promise<Courier | null> {
      try {
        const updated = await deliveryApi.decideCourier(tenantSlug, courierId, action, reason);
        const index = this.couriers.findIndex((item) => item.id === courierId);
        if (index >= 0) this.couriers[index] = updated;
        return updated;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'COURIER_DECISION_FAILED';
        return null;
      }
    },

    /** Полный сброс tenant-scoped состояния (при смене тенанта, N4). */
    reset(): void {
      this.couriers = [];
      this.active = [];
      this.loading = false;
      this.error = null;
    },
  },
});