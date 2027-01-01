/** Orders API: mock или real backend (POST @Idempotent, гостевой трекинг ?token=). */

import { apiFetch, apiFetchList } from '../http';
import { mapOrder, toCreateOrderBody, toOrderStatus } from '../mappers';
import type { BackendOrderResponse } from '../backend-types';
import type { ApiListResult } from '../types/request';
import { isMockMode } from '../../mock/mockMode';
import { orderRepository } from '../../mock/repositories/orderRepository';
import type { CartItem, CheckoutRequest, Order, OrderStatus } from '../../../types/domains/orders';
import type { OrderReviewInput } from '../../../types/domains/reviews';

/** Ключ localStorage гостевого токена заказа (client-only). */
function tokenStorageKey(orderId: string): string {
  return `sp_order_token_${orderId}`;
}

function saveOrderToken(orderId: string, token: string): void {
  // На SSR localStorage нет — трекинг сохранится только в браузере.
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(tokenStorageKey(orderId), token);
  } catch {
    // Приватный режим/квота — трекинг просто будет требовать логин.
  }
}

/** Читает сохранённый гостевой токен заказа (нужен и realtime-слою: handshake /client). */
export function readOrderToken(orderId: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(tokenStorageKey(orderId));
  } catch {
    return null;
  }
}

function errorStatus(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null) {
    return (error as { status?: number }).status;
  }
  return undefined;
}

export const ordersApi = {
  /**
   * Полный список (все страницы подряд) — для потребителей, явным образом
   * которым нужен весь список: клиентские /orders, admin/dashboard,
   * admin/customers. Для списков с UI-пагинацией используйте listPage.
   *
   * P2-5: список ходит по страницам backend (раньше тихо обрезался на 100).
   * Останавливается на hasMore=false или страховочном потолке страниц.
   */
  async list(tenantSlug: string, status?: OrderStatus): Promise<Order[]> {
    if (isMockMode()) return orderRepository.list(tenantSlug, status);
    const pageSize = 100;
    const maxPages = 50; // Страховка: 5000 заказов — дальше не крутим.
    const orders: Order[] = [];
    for (let page = 1; page <= maxPages; page += 1) {
      const { items, meta } = await apiFetchList<BackendOrderResponse>('/orders', {
        tenantSlug,
        query: { status: status ? toOrderStatus(status) : undefined, page, pageSize },
      });
      orders.push(...items.map((row) => mapOrder(row, tenantSlug)));
      if (meta.hasMore !== true) break;
    }
    return orders;
  },

  /**
   * R3-2: server-driven пагинация — ОДИН запрос страницы.
   * meta нормализуется: backend может не отдавать totalPages — считаем из
   * total/pageSize; total может отсутствовать — тогда totalPages берётся из
   * meta как есть (минимум 1).
   */
  async listPage(
    tenantSlug: string,
    params: { status?: OrderStatus; page?: number; pageSize?: number } = {},
  ): Promise<ApiListResult<Order>> {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    if (isMockMode()) return orderRepository.listPage(tenantSlug, { ...params, page, pageSize });
    const { items, meta } = await apiFetchList<BackendOrderResponse>('/orders', {
      tenantSlug,
      query: { status: params.status ? toOrderStatus(params.status) : undefined, page, pageSize },
    });
    const totalPages =
      meta.totalPages ??
      (meta.total !== undefined ? Math.max(1, Math.ceil(meta.total / pageSize)) : undefined);
    return {
      items: items.map((row) => mapOrder(row, tenantSlug)),
      meta: { ...meta, page: meta.page ?? page, pageSize: meta.pageSize ?? pageSize, totalPages },
    };
  },

  async getById(tenantSlug: string, id: string, opts?: { guestToken?: string }): Promise<Order> {
    if (isMockMode()) return orderRepository.getById(tenantSlug, id);
    const path = `/orders/${encodeURIComponent(id)}`;

    // F2: токен ПЕРВЫМ — из ссылки (?token=, другое устройство) или сохранённого
    // в localStorage. Гость не отправляет заведомо 403-ный безтокенный запрос:
    // realtime-рефреш и повторные открытия идут сразу в 200, без 403 в консоли.
    const token = opts?.guestToken ?? readOrderToken(id) ?? undefined;
    if (token) {
      try {
        const row = await apiFetch<BackendOrderResponse>(path, { tenantSlug, query: { token } });
        saveOrderToken(id, token);
        return mapOrder(row, tenantSlug);
      } catch {
        // Токен не подошёл (истёк/чужой) — падаем в безтокенный поток ниже
        // (клиент с JWT откроет заказ без токена).
      }
    }

    try {
      const row = await apiFetch<BackendOrderResponse>(path, { tenantSlug });
      return mapOrder(row, tenantSlug);
    } catch (error) {
      // Страховка: гость получил 403, а сохранённый токен ещё не пробовали —
      // ретрай с ним (например, токен появился между попытками).
      const stored = readOrderToken(id);
      if (errorStatus(error) === 403 && stored && stored !== token) {
        const row = await apiFetch<BackendOrderResponse>(path, { tenantSlug, query: { token: stored } });
        return mapOrder(row, tenantSlug);
      }
      throw error;
    }
  },

  /**
   * @param idempotencyKey — обязателен: вызывающий сторона (useCheckout)
   * генерирует его один раз на попытку оформления и переиспользует при
   * ретраях с неизменной корзиной. Ключ внутри запроса НЕ генерируется.
   */
  async create(tenantSlug: string, items: CartItem[], checkout: CheckoutRequest, idempotencyKey: string): Promise<Order> {
    if (isMockMode()) return orderRepository.create(tenantSlug, items, checkout);
    const row = await apiFetch<BackendOrderResponse>('/orders', {
      tenantSlug,
      method: 'POST',
      body: { ...toCreateOrderBody(items, checkout) },
      // Idempotency-Key обязателен: повтор сети не создаст дубль заказа.
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    if (row.customerAccessToken) saveOrderToken(row.id, row.customerAccessToken);
    return mapOrder(row, tenantSlug);
  },

  async updateStatus(tenantSlug: string, id: string, status: OrderStatus, version?: number): Promise<Order> {
    if (isMockMode()) return orderRepository.updateStatus(tenantSlug, id, status);

    // Отмена — отдельный endpoint; PATCH принимает только активные статусы.
    if (status === 'cancelled') {
      let effectiveVersion = version;
      if (effectiveVersion === undefined) {
        const current = await ordersApi.getById(tenantSlug, id);
        effectiveVersion = current.version;
      }
      const row = await apiFetch<BackendOrderResponse>(`/orders/${encodeURIComponent(id)}/cancel`, {
        tenantSlug,
        method: 'POST',
        body: { version: effectiveVersion },
      });
      return mapOrder(row, tenantSlug);
    }

    // PATCH требует version (оптимистичная блокировка): без неё подтягиваем актуальный.
    let effectiveVersion = version;
    if (effectiveVersion === undefined) {
      const current = await ordersApi.getById(tenantSlug, id);
      effectiveVersion = current.version;
    }
    const row = await apiFetch<BackendOrderResponse>(`/orders/${encodeURIComponent(id)}/status`, {
      tenantSlug,
      method: 'PATCH',
      body: { status: toOrderStatus(status), version: effectiveVersion },
    });
    return mapOrder(row, tenantSlug);
  },

  /**
   * R1.5b: отмена заказа клиентом (backend R1.5a). Guest-токен — из ссылки
   * или localStorage; version подтягивается, если вызывающий не передал.
   */
  async cancelByCustomer(
    tenantSlug: string,
    id: string,
    reason: string,
    opts: { version?: number; guestToken?: string } = {},
  ): Promise<Order> {
    if (isMockMode()) return orderRepository.cancelByCustomer(tenantSlug, id, reason, opts);
    const token = opts.guestToken ?? readOrderToken(id) ?? undefined;
    let version = opts.version;
    if (version === undefined) {
      try {
        version = (await ordersApi.getById(tenantSlug, id, token ? { guestToken: token } : undefined)).version;
      } catch {
        version = undefined;
      }
    }
    const row = await apiFetch<BackendOrderResponse>(`/orders/${encodeURIComponent(id)}/cancel-by-customer`, {
      tenantSlug,
      method: 'POST',
      query: token ? { token } : undefined,
      body: { reason, ...(version !== undefined ? { version } : {}) },
    });
    return mapOrder(row, tenantSlug);
  },

  /** Уже оставленная оценка заказа (null — не оценён). Публичный, витрина. */
  async getOrderRating(tenantSlug: string, orderId: string): Promise<number | null> {
    if (isMockMode()) return orderRepository.getRating(orderId);
    const row = await apiFetch<{ stars: number | null }>(`/tenant/orders/${encodeURIComponent(orderId)}/rating`, {
      tenantSlug,
    });
    return row.stars;
  },

  /** Оценка доставленного заказа звёздами 1–5. customerPhone — если есть у заказа. */
  async rateOrder(tenantSlug: string, orderId: string, stars: number, customerPhone?: string | null): Promise<void> {
    if (isMockMode()) return orderRepository.rate(orderId, stars);
    await apiFetch(`/tenant/orders/${encodeURIComponent(orderId)}/rating`, {
      tenantSlug,
      method: 'POST',
      body: customerPhone ? { stars, customerPhone } : { stars },
    });
  },

  /**
   * Отзыв о выполненном заказе: звёзды + необязательный текст через
   * POST /tenant/reviews (лента отзывов точки; гость — с orderAccessToken).
   * Не путать с rateOrder: это рейтинг курьера (только доставленные заказы).
   */
  async submitReview(tenantSlug: string, input: OrderReviewInput): Promise<void> {
    const text = input.text?.trim();
    const customerName = input.customerName?.trim();
    if (isMockMode()) {
      return orderRepository.addReview(input.orderId, input.rating, text);
    }
    await apiFetch('/tenant/reviews', {
      tenantSlug,
      method: 'POST',
      body: {
        orderId: input.orderId,
        rating: input.rating,
        ...(text ? { text } : {}),
        ...(customerName ? { customerName } : {}),
        ...(input.orderAccessToken ? { orderAccessToken: input.orderAccessToken } : {}),
      },
    });
  },
};