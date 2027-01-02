import type { GeoPolygon, ID, ISODateTime, MoneyCents, TenantSlug } from '../common';

export type TenantStatus = 'active' | 'pending' | 'suspended' | 'archived';

export interface TenantBranding {
  logoUrl: string | null;
  heroImageUrl: string | null;
  primaryColor: string;
  accentColor: string;
  themeMode: 'light' | 'dark';
}

export interface DayHours {
  open: boolean;
  /** Время открытия "HH:mm". */
  opensAt: string;
  /** Время закрытия "HH:mm". */
  closesAt: string;
}

/** Ключи: mon, tue, wed, thu, fri, sat, sun. */
export type TenantHours = Record<string, DayHours>;

export interface DeliveryZone {
  id: ID;
  name: string;
  deliveryFee: MoneyCents;
  minOrderAmount: MoneyCents;
  estimatedMinutes: number;
  /** K1: геометрия зоны (GeoJSON Polygon backend `tenant_settings.delivery_zone`);
   *  нет у тарифных/legacy-зон. */
  polygon?: GeoPolygon | null;
}

export interface Tenant {
  id: ID;
  slug: TenantSlug;
  name: string;
  status: TenantStatus;
  subdomain: string | null;
  branding: TenantBranding;
  hours: TenantHours;
  deliveryZones: DeliveryZone[];
  pickupAddress: string;
  supportEmail: string | null;
  planId: ID;
  createdAt: ISODateTime;
}

/** Укорочленная запись для списков в платформенной админке. */
export interface TenantSummary {
  id: ID;
  slug: TenantSlug;
  name: string;
  status: TenantStatus;
  planId: ID;
  ordersCount30d: number;
  revenue30d: MoneyCents;
  createdAt: ISODateTime;
}

/**
 * Полный набор редактируемых настроек тенанта (P3-3).
 * Форма отправляет всё целиком — partial-семантики нет.
 */
export interface TenantSettingsPatch {
  branding: TenantBranding;
  hours: TenantHours;
  deliveryZones: DeliveryZone[];
  pickupAddress: string;
  supportEmail: string | null;
}