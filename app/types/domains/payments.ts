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

export type SubscriptionPlanId = 'starter' | 'growth' | 'pro';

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