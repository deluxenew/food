/** Mock-репозиторий заказов. */

import type { ApiListResult } from '../../api/types/request';
import type {
  CartItem,
  CheckoutRequest,
  Order,
  OrderStatus,
} from '../../../types/domains/orders';
import { orders } from '../data/orders';
import { findTenantBySlug } from '../data/tenants';
import { MockApiError, MockNotFoundError, simulateLatency } from '../mockMode';
import { CANCEL_WINDOW_MIN, canCancelByCustomer, cancelInputError } from '../../../utils/order-cancel';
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
    // F1: паритет backend — доставка ниже минимальной суммы зоны → 422 с
    // details {minOrder, subtotal} (строки рублей, как реальный API).
    if (checkout.channel === 'delivery') {
      const zones = findTenantBySlug(tenantSlug)?.deliveryZones ?? [];
      const minOrder = zones.reduce((min, zone) => Math.min(min, zone.minOrderAmount), Number.POSITIVE_INFINITY);
      const payable = Math.max(0, subtotal - discount);
      if (Number.isFinite(minOrder) && minOrder > 0 && payable < minOrder) {
        throw new MockApiError(422, 'Сумма заказа ниже минимальной для доставки', {
          minOrder: (minOrder / 100).toFixed(2),
          subtotal: (payable / 100).toFixed(2),
        });
      }
    }
    const deliveryFee = checkout.channel === 'delivery' ? 15_000 : 0;
    const order: Order = {
      id: `ord-${Date.now()}`,
      tenantSlug,
      number: nextNumber(tenantSlug),
      channel: checkout.channel,
      status: 'created',
      /** R1.5b: версия с первого заказа — оптимистичная блокировка и отмена (как backend). */
      version: 1,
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
      // T07: зеркало ответа backend — предзаказ/QR-стол из checkout.
      scheduledAt: checkout.scheduledAt ?? null,
      tableId: checkout.tableId ?? null,
      tableLabel: checkout.tableLabel ?? null,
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

  /**
   * R1.5b: отмена клиентом — mock-паритет POST /orders/:id/cancel-by-customer.
   * Правила (статус CREATED/CONFIRMED, окно, причина, version) — как у
   * backend R1.5a; fetch-слой и UI видят те же коды 404/409/422.
   */
  async cancelByCustomer(
    tenantSlug: string,
    id: string,
    reason: string,
    opts: { version?: number } = {},
  ): Promise<Order> {
    await simulateLatency();
    const order = orders.find((item) => item.tenantSlug === tenantSlug && item.id === id);
    if (!order) throw new MockApiError(404, 'Заказ не найден');

    const inputError = cancelInputError(reason, opts.version, order.version);
    if (inputError) {
      throw new MockApiError(opts.version !== undefined && order.version !== opts.version ? 409 : 422, inputError);
    }
    if (!canCancelByCustomer(order, { windowMin: CANCEL_WINDOW_MIN })) {
      throw new MockApiError(409, 'Отмена доступна только для созданного/подтверждённого заказа в окне отмены');
    }

    order.status = 'cancelled';
    order.paymentStatus = order.paymentStatus === 'paid' ? 'refunded' : order.paymentStatus;
    order.version = (order.version ?? 1) + 1;
    order.updatedAt = new Date().toISOString();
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

  /**
   * Отзыв о заказе (mock, POST /tenant/reviews): звёзды + необязательный текст.
   * Повторная отправка разрешена (у backend order_reviews без unique по orderId);
   * оценка заказа фиксируется, чтобы карточка «уже оценён» работала в UI.
   */
  async addReview(orderId: string, rating: number, _text?: string): Promise<void> {
    await simulateLatency();
    mockOrderRatings.set(orderId, rating);
  },
};