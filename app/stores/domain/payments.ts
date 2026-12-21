/** Доменный store платежей и подписок. */

import { defineStore } from 'pinia';
import { paymentsApi } from '../../services/api/endpoints/payments';
import type {
  Payment,
  PaymentMethod,
  PlatformInvoice,
  PlatformInvoiceQuery,
  SubscriptionPlan,
  SubscriptionPlanId,
  SubscriptionStatusUpdate,
  TenantSubscription,
} from '../../types/domains/payments';

interface PaymentsState {
  methods: PaymentMethod[];
  payments: Payment[];
  plans: SubscriptionPlan[];
  subscriptions: TenantSubscription[];
  invoices: PlatformInvoice[];
  loading: boolean;
  error: string | null;
}

export const usePaymentsStore = defineStore('payments', {
  state: (): PaymentsState => ({
    methods: [],
    payments: [],
    plans: [],
    subscriptions: [],
    invoices: [],
    loading: false,
    error: null,
  }),

  actions: {
    async loadMethods(tenantSlug: string): Promise<void> {
      try {
        this.methods = await paymentsApi.listMethods(tenantSlug);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PAYMENT_METHODS_FAILED';
      }
    },

    async loadPayments(tenantSlug: string): Promise<void> {
      this.loading = true;
      try {
        this.payments = await paymentsApi.listPayments(tenantSlug);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PAYMENTS_FAILED';
      } finally {
        this.loading = false;
      }
    },

    async loadPlans(): Promise<void> {
      try {
        this.plans = await paymentsApi.listPlans();
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLANS_FAILED';
      }
    },

    async loadSubscriptions(): Promise<void> {
      try {
        this.subscriptions = await paymentsApi.listSubscriptions();
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'SUBSCRIPTIONS_FAILED';
      }
    },

    async changePlan(tenantSlug: string, planId: SubscriptionPlanId): Promise<void> {
      const updated = await paymentsApi.changePlan(tenantSlug, planId);
      const index = this.subscriptions.findIndex((item) => item.tenantSlug === tenantSlug);
      // Патчим поля, а не заменяем строку: id подписки (B-SA2) сохраняется.
      const existing = this.subscriptions[index];
      if (existing) {
        this.subscriptions[index] = {
          ...existing,
          planId: updated.planId,
          status: updated.status,
          renewsAt: updated.renewsAt,
        };
      }
    },

    /* --------------------- F-SA5: подписки/invoices (B-SA2) --------------------- */

    /** Инвойсы платформы с фильтрами; ошибка → error (пустой список). */
    async loadInvoices(query: PlatformInvoiceQuery = {}): Promise<void> {
      try {
        this.invoices = await paymentsApi.listInvoices(query);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'INVOICES_FAILED';
        this.invoices = [];
      }
    },

    /** Продление подписки: патчим строку (renewsAt/status), ошибка → null. */
    async renewSubscription(id: string): Promise<TenantSubscription | null> {
      try {
        const updated = await paymentsApi.renewSubscription(id);
        const index = this.subscriptions.findIndex((item) => item.id === id);
        if (index >= 0) this.subscriptions[index] = updated;
        return updated;
      } catch {
        return null;
      }
    },

    /** Смена статуса подписки (CANCELLED ≠ отмена тенанта); ошибка → null. */
    async changeSubscriptionStatus(id: string, status: SubscriptionStatusUpdate): Promise<TenantSubscription | null> {
      try {
        const updated = await paymentsApi.changeSubscriptionStatus(id, status);
        const index = this.subscriptions.findIndex((item) => item.id === id);
        if (index >= 0) this.subscriptions[index] = updated;
        return updated;
      } catch {
        return null;
      }
    },

    /**
     * Сброс tenant-scoped состояния (при смене тенанта, N4): методы и платежи.
     * Тарифы и подписки — платформенные данные, не зависят от тенанта.
     */
    reset(): void {
      this.methods = [];
      this.payments = [];
      this.loading = false;
      this.error = null;
    },
  },
});