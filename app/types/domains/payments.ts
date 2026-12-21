import type { ID, ISODateTime, MoneyCents } from '../common';

export type PaymentMethodType = 'cash' | 'card_online' | 'card_pickup' | 'online';

export interface PaymentMethod {
  id: ID;
  tenantSlug: ID;
  type: PaymentMethodType;
  label: string;
  isOnline: boolean;
  isActive: boolean;
}

export type PaymentStatus = 'pending' | 'succeeded' | 'failed' | 'refunded';

export interface Payment {
  id: ID;
  tenantSlug: ID;
  orderId: ID;
  methodId: ID;
  amount: MoneyCents;
  status: PaymentStatus;
  createdAt: ISODateTime;
}

/**
 * Тарифы — единый enum backend (F-SA3): zod `createTenantSchema` и `PLAN_PRICES`
 * (`FREE/BASIC/BUSINESS/PREMIUM`). Легаси-значения `starter/growth/pro` удалены.
 */
export type SubscriptionPlanId = 'FREE' | 'BASIC' | 'BUSINESS' | 'PREMIUM';

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  name: string;
  pricePerMonth: MoneyCents;
  currency: string;
  features: string[];
  maxStaffAccounts: number;
  maxProducts: number;
}

export type SubscriptionStatus = 'active' | 'past_due' | 'cancelled';

export interface TenantSubscription {
  /** Id подписки (аддитивно, B-SA2) — для PATCH/POST `/platform/subscriptions/:id/*`. */
  id: ID;
  tenantSlug: ID;
  planId: SubscriptionPlanId;
  status: SubscriptionStatus;
  renewsAt: ISODateTime;
}

/** Backend-enum для PATCH /platform/subscriptions/:id/status (B-SA2). */
export type SubscriptionStatusUpdate = 'ACTIVE' | 'PAST_DUE' | 'CANCELLED';

export type InvoiceStatus = 'PENDING' | 'PAID' | 'VOID';

/** Инвойс платформы (GET /platform/invoices, B-SA2); amount — копейки (backend отдаёт строку рублей). */
export interface PlatformInvoice {
  id: ID;
  tenantId: ID;
  tenantSlug: ID;
  tenantName: string;
  subscriptionId: ID;
  amount: MoneyCents;
  status: InvoiceStatus;
  provider: string;
  providerInvoiceId: string | null;
  paidAt: ISODateTime | null;
  createdAt: ISODateTime;
}

export interface PlatformInvoiceQuery {
  tenantId?: ID;
  status?: InvoiceStatus;
  page?: number;
  pageSize?: number;
}