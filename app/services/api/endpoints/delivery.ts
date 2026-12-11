/** Delivery API. */

import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { deliveryRepository } from '../../mock/repositories/deliveryRepository';
import type { Courier, DeliveryAssignment, DeliveryAssignmentStatus } from '../../../types/domains/delivery';

export const deliveryApi = {
  async listCouriers(tenantSlug: string): Promise<Courier[]> {
    if (isMockMode()) return deliveryRepository.listCouriers(tenantSlug);
    return apiFetch<Courier[]>('/delivery/couriers', { tenantSlug });
  },

  async listActive(tenantSlug: string): Promise<DeliveryAssignment[]> {
    if (isMockMode()) return deliveryRepository.listActive(tenantSlug);
    return apiFetch<DeliveryAssignment[]>('/delivery/active', { tenantSlug });
  },

  async assignCourier(tenantSlug: string, orderId: string, courierId: string): Promise<DeliveryAssignment> {
    if (isMockMode()) return deliveryRepository.assignCourier(tenantSlug, orderId, courierId);
    return apiFetch<DeliveryAssignment>('/delivery/assign', {
      tenantSlug,
      method: 'POST',
      body: { orderId, courierId },
    });
  },

  async updateAssignmentStatus(id: string, status: DeliveryAssignmentStatus): Promise<DeliveryAssignment> {
    if (isMockMode()) return deliveryRepository.updateAssignmentStatus(id, status);
    return apiFetch<DeliveryAssignment>(`/delivery/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status },
    });
  },
};