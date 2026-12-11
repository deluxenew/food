/** Работа с деньгами: все суммы хранятся в копейках (integer cents). */

import type { MoneyCents } from '../types/common';

const DEFAULT_LOCALE = 'ru-RU';
const DEFAULT_CURRENCY = 'RUB';

/** Форматирует копейки в строку вида "1 234,50 ₽". */
export function formatMoney(
  cents: MoneyCents,
  currency: string = DEFAULT_CURRENCY,
  locale: string = DEFAULT_LOCALE,
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(cents / 100);
}

/** Форматирует копейки без символа валюты: "1 234,50". */
export function formatAmount(cents: MoneyCents, locale: string = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

/** Конвертирует "12.34" / 12.34 в копейки (integer, с округлением). */
export function toCents(value: string | number): MoneyCents {
  const numeric = typeof value === 'string' ? Number(value.replace(',', '.')) : value;
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  return Math.round(numeric * 100);
}

/** Складывает список сумм в копейках. */
export function sumCents(values: readonly MoneyCents[]): MoneyCents {
  return values.reduce((acc, value) => acc + value, 0);
}

/** Процент от суммы с округлением до копеек. */
export function percentOf(cents: MoneyCents, percent: number): MoneyCents {
  return Math.round((cents * percent) / 100);
}

/** Процент изменения между двумя значениями (для метрик, null если база = 0). */
export function percentDelta(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}