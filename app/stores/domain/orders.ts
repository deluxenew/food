/** Доменный store заказов. */

import { defineStore } from 'pinia';
import { ordersApi } from '../../services/api/endpoints/orders';
import { upsertMyOrder } from '../../services/orders/my-orders-registry';
import type { ListMeta } from '../../services/api/types/request';
import type { CartItem, CheckoutRequest, Order, OrderStatus } from '../../types/domains/orders';

interface OrdersState {
  orders: Order[];
  current: Order | null;
  loading: boolean;
  error: string | null;
  statusFilter: OrderStatus | null;
  /** R3-2: server-driven пагинация — текущая страница/размер + meta ответа. */
  page: number;
  pageSize: number;
  meta: ListMeta | null;
}

export const useOrdersStore = defineStore('orders', {
  state: (): OrdersState => ({
    orders: [],
    current: null,
    loading: false,
    error: null,
    statusFilter: null,
    page: 1,
    pageSize: 20,
    meta: null,
  }),

  actions: {
    async load(tenantSlug: string, status?: OrderStatus): Promise<void> {
      this.loading = true;
      this.error = null;
      try {
        this.orders = await ordersApi.list(tenantSlug, status ?? this.statusFilter ?? undefined);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'ORDERS_LOAD_FAILED';
      } finally {
        this.loading = false;
      }
    },

    /**
     * R3-2: загружает ОДНУ страницу списка (server-driven пагинация).
     * meta из ответа становится состоянием (total/totalPages/hasMore) —
     * UI-пагинация рисует кнопки без знания размера выборки.
     */
    async loadPage(
      tenantSlug: string,
      opts: { page?: number; status?: OrderStatus } = {},
    ): Promise<void> {
      this.loading = true;
      this.error = null;
      const page = opts.page ?? this.page;
      const status = opts.status ?? this.statusFilter ?? undefined;
      try {
        const { items, meta } = await ordersApi.listPage(tenantSlug, {
          status,
          page,
          pageSize: this.pageSize,
        });
        this.orders = items;
        this.meta = meta;
        this.page = meta.page ?? page;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'ORDERS_LOAD_FAILED';
      } finally {
        this.loading = false;
      }
    },

    async loadById(tenantSlug: string, id: string, opts?: { guestToken?: string }): Promise<Order | null> {
      this.loading = true;
      this.error = null;
      try {
        this.current = await ordersApi.getById(tenantSlug, id, opts);
        return this.current;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'ORDER_LOAD_FAILED';
        return null;
      } finally {
        this.loading = false;
      }
    },

    /**
     * F1: ошибку пробрасываем — useCheckout маппит её в текст формы
     * (422 с details.minOrder → «Минимальная сумма…»); состояние error тоже фиксируем.
     */
    async create(tenantSlug: string, items: CartItem[], checkout: CheckoutRequest, idempotencyKey: string): Promise<Order | null> {
      this.loading = true;
      this.error = null;
      try {
        const order = await ordersApi.create(tenantSlug, items, checkout, idempotencyKey);
        this.current = order;
        // Мини-реестр «Мои заказы»: клиентский список в real-режиме недоступен
        // (GET /orders — staff-only), поэтому запись хранится локально.
        upsertMyOrder(tenantSlug, order);
        return order;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'ORDER_CREATE_FAILED';
        throw error;
      } finally {
        this.loading = false;
      }
    },

    async updateStatus(tenantSlug: string, id: string, status: OrderStatus, version?: number): Promise<Order | null> {
      try {
        // version — оптимистичная блокировка backend (real-режим).
        const order = await ordersApi.updateStatus(tenantSlug, id, status, version);
        const index = this.orders.findIndex((entry) => entry.id === id);
        if (index >= 0) this.orders[index] = order;
        if (this.current?.id === id) this.current = order;
        return order;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'ORDER_UPDATE_FAILED';
        return null;
      }
    },

    /**
     * R1.5b: отмена клиентом (backend R1.5a). Обновляет и список, и current;
     * ошибку пробрасываем — UI показывает причину (409/422/404).
     */
    async cancelByCustomer(
      tenantSlug: string,
      id: string,
      reason: string,
      opts: { version?: number; guestToken?: string } = {},
    ): Promise<Order> {
      this.error = null;
      try {
        const order = await ordersApi.cancelByCustomer(tenantSlug, id, reason, opts);
        const index = this.orders.findIndex((entry) => entry.id === id);
        if (index >= 0) this.orders[index] = order;
        if (this.current?.id === id) this.current = order;
        return order;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'ORDER_CANCEL_FAILED';
        throw error;
      }
    },

    setStatusFilter(status: OrderStatus | null): void {
      this.statusFilter = status;
    },

    /** Полный сброс tenant-scoped состояния (при смене тенанта, N4). */
    reset(): void {
      this.orders = [];
      this.current = null;
      this.loading = false;
      this.error = null;
      this.statusFilter = null;
      this.page = 1;
      this.meta = null;
    },
  },
});