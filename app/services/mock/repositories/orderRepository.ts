/** Mock-репозиторий заказов. */

import type { ApiListResult } from '../../api/types/request';
import type {
  CartItem,
  CheckoutRequest,
  Order,
  OrderStatus,
} from '../../../types/domains/orders';
import { orders } from '../data/orders';
import { MockNotFoundError, simulateLatency } from '../mockMode';
import { PROMO_RATES } from '../../../stores/cart';

function nextNumber(tenantSlug: string): number {
  const tenantOrders = orders.filter((order) => order.tenantSlug === tenantSlug);
  const max = tenantOrders.reduce((acc, order) => Math.max(acc, order.number), 1000);
  return max + 1;
}

/** R3-2: параметры постраничного списка (mock slice + meta). */
export interface ListPageParams {
  status?: OrderStatus;
  page?: number;
  pageSize?: number;
}

/** Mock-оценки доставленных заказов: orderId → звёзды (in-memory). */
const mockOrderRatings = new Map<string, number>();

export const orderRepository = {
  async list(tenantSlug: string, status?: OrderStatus): Promise<Order[]> {
    await simulateLatency(80);
    return orders
      .filter((order) => order.tenantSlug === tenantSlug)
      .filter((order) => (status ? order.status === status : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  /**
   * R3-2: server-driven пагинация — slice текущей страницы + meta
   * {page, pageSize, total, totalPages, hasMore}. Сортировка как у list
   * (свежие сверху), страница клампится в [1, totalPages].
   */
  async listPage(tenantSlug: string, params: ListPageParams = {}): Promise<ApiListResult<Order>> {
    await simulateLatency(80);
    const pageSize = Math.max(1, Math.floor(params.pageSize ?? 20));
    const filtered = orders
      .filter((order) => order.tenantSlug === tenantSlug)
      .filter((order) => (params.status ? order.status === params.status : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, Math.floor(params.page ?? 1)), totalPages);
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      meta: {
        page,
        pageSize,
        total,
        totalPages,
        hasMore: page < totalPages,
      },
    };
  },

  async getById(tenantSlug: string, id: string): Promise<Order> {
    await simulateLatency(60);
    const order = orders.find((item) => item.tenantSlug === tenantSlug && item.id === id);
    if (!order) {
      throw new MockNotFoundError(`order:${id}`);
    }
    return order;
  },

  async create(tenantSlug: string, items: CartItem[], checkout: CheckoutRequest): Promise<Order> {
    await simulateLatency(150);
    const subtotal = items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
    // P3-7: ставки промокодов — единый источник PROMO_RATES (как в cart-store).
    const promoCode = checkout.promoCode?.toUpperCase() ?? '';
    const promoRate = PROMO_RATES[promoCode] ?? 0;
    const discount = Math.round((subtotal * promoRate) / 100);
    const deliveryFee = checkout.channel === 'delivery' ? 15_000 : 0;
    const order: Order = {
      id: `ord-${Date.now()}`,
      tenantSlug,
      number: nextNumber(tenantSlug),
      channel: checkout.channel,
      status: 'created',
      paymentStatus: checkout.paymentMethodId ? 'paid' : 'pending',
      items: items.map((item) => ({
        productId: item.productId,
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        modifiers: item.modifiers,
        note: item.note,
      })),
      subtotal,
      deliveryFee,
      discount,
      total: Math.max(0, subtotal - discount) + deliveryFee,
      currency: 'RUB',
      customerName: checkout.customerName ?? null,
      customerPhone: checkout.customerPhone ?? null,
      deliveryAddress: checkout.deliveryAddress ?? null,
      promoCode: checkout.promoCode ?? null,
      note: checkout.note ?? null,
      courierId: null,
      estimatedReadyAt: new Date(Date.now() + 20 * 60_000).toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    orders.unshift(order);
    return order;
  },

  async updateStatus(tenantSlug: string, id: string, status: OrderStatus): Promise<Order> {
    await simulateLatency();
    const order = orders.find((item) => item.tenantSlug === tenantSlug && item.id === id);
    if (!order) {
      throw new MockNotFoundError(`order:${id}`);
    }
    order.status = status;
    order.updatedAt = new Date().toISOString();
    if (status === 'cancelled') {
      order.paymentStatus = order.paymentStatus === 'paid' ? 'refunded' : order.paymentStatus;
    }
    return { ...order };
  },

  /** Оценка доставленного заказа (mock): null — не оценён. */
  async getRating(orderId: string): Promise<number | null> {
    await simulateLatency(60);
    return mockOrderRatings.get(orderId) ?? null;
  },

  /** Оценка доставленного заказа (mock): повтор — ошибка (как backend 409). */
  async rate(orderId: string, stars: number): Promise<void> {
    await simulateLatency();
    if (mockOrderRatings.has(orderId)) {
      throw new Error('Оценка этого заказа уже оставлена');
    }
    mockOrderRatings.set(orderId, stars);
  },
};