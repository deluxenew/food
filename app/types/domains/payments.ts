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

/** Mock-тарифы + реальные планы backend (FREE/BASIC/BUSINESS/PREMIUM). */
export type SubscriptionPlanId = 'starter' | 'growth' | 'pro' | 'FREE' | 'BASIC' | 'BUSINESS' | 'PREMIUM';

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
  tenantSlug: ID;
  planId: SubscriptionPlanId;
  status: SubscriptionStatus;
  renewsAt: ISODateTime;
}