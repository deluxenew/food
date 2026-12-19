/**
 * Delivery API.
 * Real: GET /tenant/couriers + GET /tenant/delivery; назначение — POST
 * /tenant/delivery/:id/assign {courierId}; статус — PATCH /tenant/delivery/:id/status
 * (backend-энум: PICKED_UP/DELIVERING/DELIVERED).
 */

import { apiFetch } from '../http';
import { mapCourier, mapDelivery, toDeliveryStatus } from '../mappers';
import type { BackendCourierRow, BackendDeliveryRow } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { deliveryRepository } from '../../mock/repositories/deliveryRepository';
import type { Courier, CourierLocation, DeliveryAssignment, DeliveryAssignmentStatus } from '../../../types/domains/delivery';

export const deliveryApi = {
  async listCouriers(tenantSlug: string): Promise<Courier[]> {
    if (isMockMode()) return deliveryRepository.listCouriers(tenantSlug);
    const rows = await apiFetch<BackendCourierRow[]>('/tenant/couriers', { tenantSlug });
    return rows.map((row) => mapCourier(row, tenantSlug));
  },

  async listActive(tenantSlug: string): Promise<DeliveryAssignment[]> {
    if (isMockMode()) return deliveryRepository.listActive(tenantSlug);
    const rows = await apiFetch<BackendDeliveryRow[]>('/tenant/delivery', { tenantSlug });
    return rows.map((row) => mapDelivery(row));
  },

  async assignCourier(tenantSlug: string, orderId: string, courierId: string): Promise<DeliveryAssignment> {
    if (isMockMode()) return deliveryRepository.assignCourier(tenantSlug, orderId, courierId);
    // Назначение привязано к заданию доставки (delivery id), а не к заказу.
    const rows = await apiFetch<BackendDeliveryRow[]>('/tenant/delivery', { tenantSlug });
    const assignment = rows.find((row) => row.orderId === orderId);
    if (!assignment) throw new Error('Задание доставки для заказа не найдено');
    const updated = await apiFetch<BackendDeliveryRow>(
      `/tenant/delivery/${encodeURIComponent(assignment.id)}/assign`,
      { tenantSlug, method: 'POST', body: { courierId } },
    );
    return mapDelivery(updated);
  },

  async updateAssignmentStatus(id: string, status: DeliveryAssignmentStatus): Promise<DeliveryAssignment> {
    if (isMockMode()) return deliveryRepository.updateAssignmentStatus(id, status);
    const updated = await apiFetch<BackendDeliveryRow>(`/tenant/delivery/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status: toDeliveryStatus(status) },
    });
    return mapDelivery(updated);
  },

  /**
   * R1.1d: последняя позиция курьера (public-эндпоинт backend по guest-токену).
   * Real-режим без токена вернёт 404 — вызывающая сторона ловит ошибку.
   */
  async getCourierLocation(tenantSlug: string, orderId: string, token?: string): Promise<CourierLocation | null> {
    if (isMockMode()) return deliveryRepository.getCourierLocation(orderId);
    return apiFetch<CourierLocation | null>(`/tenant/orders/${encodeURIComponent(orderId)}/courier-location`, {
      tenantSlug,
      query: token ? { token } : undefined,
    });
  },

  /** Ручная коррекция рейтинга курьера (только owner; сотые 0–500 или null). */
  async setCourierRating(tenantSlug: string, courierId: string, ratingHundredths: number | null): Promise<Courier> {
    if (isMockMode()) return deliveryRepository.setCourierRating(tenantSlug, courierId, ratingHundredths);
    const row = await apiFetch<BackendCourierRow>(`/tenant/couriers/${encodeURIComponent(courierId)}/rating`, {
      tenantSlug,
      method: 'PATCH',
      body: { ratingHundredths },
    });
    return mapCourier(row, tenantSlug);
  },
};