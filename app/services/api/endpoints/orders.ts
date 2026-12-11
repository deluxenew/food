/** Orders API. */

import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { orderRepository } from '../../mock/repositories/orderRepository';
import type { CartItem, CheckoutRequest, Order, OrderStatus } from '../../../types/domains/orders';

export const ordersApi = {
  async list(tenantSlug: string, status?: OrderStatus): Promise<Order[]> {
    if (isMockMode()) return orderRepository.list(tenantSlug, status);
    return apiFetch<Order[]>('/orders', { tenantSlug, query: { status } });
  },

  async getById(tenantSlug: string, id: string): Promise<Order> {
    if (isMockMode()) return orderRepository.getById(tenantSlug, id);
    return apiFetch<Order>(`/orders/${encodeURIComponent(id)}`, { tenantSlug });
  },

  async create(tenantSlug: string, items: CartItem[], checkout: CheckoutRequest): Promise<Order> {
    if (isMockMode()) return orderRepository.create(tenantSlug, items, checkout);
    return apiFetch<Order>('/orders', {
      tenantSlug,
      method: 'POST',
      body: { ...checkout, items },
    });
  },

  async updateStatus(tenantSlug: string, id: string, status: OrderStatus): Promise<Order> {
    if (isMockMode()) return orderRepository.updateStatus(tenantSlug, id, status);
    return apiFetch<Order>(`/orders/${encodeURIComponent(id)}/status`, {
      tenantSlug,
      method: 'PATCH',
      body: { status },
    });
  },
};