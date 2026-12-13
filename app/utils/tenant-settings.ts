/**
 * P3-3: форма настроек тенанта (брендинг / часы / зоны доставки).
 * Чистые функции без Nuxt-зависимостей — покрыты юнит-тестами.
 */

import { toCents } from './money';
import { safeUUID } from './uuid';
import { DAY_KEYS, type DayKey } from './dates';
import type { DeliveryZone, Tenant, TenantHours, TenantSettingsPatch } from '../types/domains/tenant';

/** Ключи дней — общий DAY_KEYS из utils/dates (порядок — как в UI). */

/** Метка дня для компактного UI настроек (Пн/Вт/…), в отличие от DAY_LABELS дат. */
export const DAY_SHORT_LABELS: Record<DayKey, string> = {
  mon: 'Пн',
  tue: 'Вт',
  wed: 'Ср',
  thu: 'Чт',
  fri: 'Пт',
  sat: 'Сб',
  sun: 'Вс',
};

/** Строка зоны доставки в форме: деньги — строками (вводят в рублях). */
export interface ZoneFormRow {
  id: string;
  name: string;
  deliveryFeeRub: string;
  minOrderRub: string;
  estimatedMinutes: string;
}

/** Состояние формы настроек (деньги — строки для полей ввода). */
export interface SettingsFormState {
  logoUrl: string;
  heroImageUrl: string;
  primaryColor: string;
  accentColor: string;
  themeMode: 'light' | 'dark';
  hours: TenantHours;
  zones: ZoneFormRow[];
  pickupAddress: string;
  supportEmail: string;
}

/** Дефолтное пустое состояние формы (до загрузки тенанта). */
export function emptySettingsForm(): SettingsFormState {
  const hours: TenantHours = {};
  for (const day of DAY_KEYS) {
    hours[day] = { open: true, opensAt: '10:00', closesAt: '22:00' };
  }
  return {
    logoUrl: '',
    heroImageUrl: '',
    primaryColor: '#c2703d',
    accentColor: '#f4b04a',
    themeMode: 'light',
    hours,
    zones: [],
    pickupAddress: '',
    supportEmail: '',
  };
}

/** Инициализация формы из тенанта. Дни вне DAY_KEYS не теряются. */
export function settingsFormFromTenant(tenant: Tenant): SettingsFormState {
  const hours: TenantHours = {};
  for (const day of DAY_KEYS) {
    hours[day] = { ...(tenant.hours[day] ?? { open: true, opensAt: '10:00', closesAt: '22:00' }) };
  }
  for (const [day, dayHours] of Object.entries(tenant.hours)) {
    hours[day] ??= { ...dayHours };
  }
  return {
    logoUrl: tenant.branding.logoUrl ?? '',
    heroImageUrl: tenant.branding.heroImageUrl ?? '',
    primaryColor: tenant.branding.primaryColor,
    accentColor: tenant.branding.accentColor,
    themeMode: tenant.branding.themeMode,
    hours,
    zones: tenant.deliveryZones.map((zone) => ({
      id: zone.id,
      name: zone.name,
      deliveryFeeRub: String(zone.deliveryFee / 100),
      minOrderRub: String(zone.minOrderAmount / 100),
      estimatedMinutes: String(zone.estimatedMinutes),
    })),
    pickupAddress: tenant.pickupAddress,
    supportEmail: tenant.supportEmail ?? '',
  };
}

/** HEX-цвет: #rgb или #rrggbb. */
export function isValidHexColor(value: string): boolean {
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value);
}

/** Время "HH:mm" (00:00–23:59). */
export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Валидация формы: поле(ключ) → сообщение об ошибке. Пустой объект — всё валидно. */
export function validateSettingsForm(form: SettingsFormState): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!isValidHexColor(form.primaryColor)) {
    errors['primaryColor'] = 'HEX-цвет, например #c2703d';
  }
  if (!isValidHexColor(form.accentColor)) {
    errors['accentColor'] = 'HEX-цвет, например #f4b04a';
  }

  for (const day of DAY_KEYS) {
    const hours = form.hours[day];
    if (!hours?.open) continue;
    if (!isValidTime(hours.opensAt)) {
      errors[`hours.${day}.opensAt`] = 'Время в формате ЧЧ:ММ';
    }
    if (!isValidTime(hours.closesAt)) {
      errors[`hours.${day}.closesAt`] = 'Время в формате ЧЧ:ММ';
    }
    if (isValidTime(hours.opensAt) && isValidTime(hours.closesAt) && hours.closesAt <= hours.opensAt) {
      errors[`hours.${day}.closesAt`] = 'Закрытие должно быть позже открытия';
    }
  }

  form.zones.forEach((zone, index) => {
    if (!zone.name.trim()) {
      errors[`zones.${index}.name`] = 'Укажите название зоны';
    }
    const fee = Number(zone.deliveryFeeRub.replace(',', '.'));
    if (!Number.isFinite(fee) || fee < 0) {
      errors[`zones.${index}.deliveryFee`] = 'Стоимость доставки ≥ 0';
    }
    const minOrder = Number(zone.minOrderRub.replace(',', '.'));
    if (!Number.isFinite(minOrder) || minOrder < 0) {
      errors[`zones.${index}.minOrder`] = 'Минимальный заказ ≥ 0';
    }
    const minutes = Number(zone.estimatedMinutes);
    if (!Number.isInteger(minutes) || minutes <= 0) {
      errors[`zones.${index}.minutes`] = 'Целое число минут > 0';
    }
  });

  return errors;
}

/** Собирает patch из формы: рубли → копейки, пустые строки → null/дефолты. */
export function settingsPatchFromForm(form: SettingsFormState): TenantSettingsPatch {
  const hours: TenantHours = {};
  for (const [day, hoursOfDay] of Object.entries(form.hours)) {
    hours[day] = {
      open: hoursOfDay.open,
      opensAt: hoursOfDay.opensAt,
      closesAt: hoursOfDay.closesAt,
    };
  }

  const zones: DeliveryZone[] = form.zones.map((zone) => ({
    id: zone.id || safeUUID(),
    name: zone.name.trim(),
    deliveryFee: toCents(zone.deliveryFeeRub),
    minOrderAmount: toCents(zone.minOrderRub),
    estimatedMinutes: Math.max(1, Math.round(Number(zone.estimatedMinutes) || 0)),
  }));

  return {
    branding: {
      logoUrl: form.logoUrl.trim() || null,
      heroImageUrl: form.heroImageUrl.trim() || null,
      primaryColor: form.primaryColor,
      accentColor: form.accentColor,
      themeMode: form.themeMode,
    },
    hours,
    deliveryZones: zones,
    pickupAddress: form.pickupAddress.trim(),
    supportEmail: form.supportEmail.trim() || null,
  };
}