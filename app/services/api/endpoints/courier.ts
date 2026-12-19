/**
 * Кабинет курьера (R1.1b): лента/деталь/accept/статус/earnings.
 * Real: /courier/* + PATCH /tenant/delivery/:id/status (как admin-доставка);
 * mock: courierRepository (sessionStorage, паритет R1.1a).
 */

import { apiFetch } from '../http';
import { mapCourierEarnings, mapCourierTask, toCourierTaskBackendStatus } from '../mappers';
import type { BackendCourierEarnings, BackendDeliveryRow } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { courierRepository } from '../../mock/repositories/courierRepository';
import type { CourierEarnings, CourierLocation, CourierTask, CourierTaskStatus } from '../../../types/domains/delivery';

export const courierApi = {
  async listTasks(tenantSlug?: string): Promise<CourierTask[]> {
    if (isMockMode()) return courierRepository.listTasks();
    const rows = await apiFetch<BackendDeliveryRow[]>('/courier/delivery', { tenantSlug });
    return rows.map(mapCourierTask);
  },

  async detail(deliveryId: string, tenantSlug?: string): Promise<CourierTask> {
    if (isMockMode()) return courierRepository.detail(deliveryId);
    const row = await apiFetch<BackendDeliveryRow>(`/courier/delivery/${encodeURIComponent(deliveryId)}`, {
      tenantSlug,
    });
    return mapCourierTask(row);
  },

  async accept(deliveryId: string, tenantSlug?: string): Promise<CourierTask> {
    if (isMockMode()) return courierRepository.accept(deliveryId);
    const row = await apiFetch<BackendDeliveryRow>(`/courier/delivery/${encodeURIComponent(deliveryId)}/accept`, {
      tenantSlug,
      method: 'POST',
    });
    return mapCourierTask(row);
  },

  async updateStatus(deliveryId: string, status: CourierTaskStatus): Promise<CourierTask> {
    if (isMockMode()) return courierRepository.updateStatus(deliveryId, status);
    const row = await apiFetch<BackendDeliveryRow>(`/tenant/delivery/${encodeURIComponent(deliveryId)}/status`, {
      method: 'PATCH',
      body: { status: toCourierTaskBackendStatus(status) },
    });
    return mapCourierTask(row);
  },

  /** R1.1d: публикация живой позиции курьера (backend R1.1c). */
  async publishLocation(
    deliveryId: string,
    point: { lat: number; lon: number },
    tenantSlug?: string,
  ): Promise<CourierLocation> {
    if (isMockMode()) return courierRepository.publishLocation(deliveryId, point);
    return apiFetch<CourierLocation>(`/courier/delivery/${encodeURIComponent(deliveryId)}/location`, {
      tenantSlug,
      method: 'POST',
      body: { lat: point.lat, lon: point.lon },
    });
  },

  async earnings(from?: string, to?: string, tenantSlug?: string): Promise<CourierEarnings> {
    if (isMockMode()) return courierRepository.earnings(from, to);
    const row = await apiFetch<BackendCourierEarnings>('/courier/earnings', {
      tenantSlug,
      query: { from, to },
    });
    return mapCourierEarnings(row);
  },
};
