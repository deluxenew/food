/** Работа с деньгами: все суммы хранятся в копейках (integer cents). */

import type { MoneyCents } from '../types/common';

const DEFAULT_LOCALE = 'ru-RU';
const DEFAULT_CURRENCY = 'RUB';

/**
 * N9-2: кэш Intl.NumberFormat по ключу locale+currency+options.
 * Повторные вызовы formatMoney/formatAmount не создают новые форматтеры.
 */
const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(key: string, factory: () => Intl.NumberFormat): Intl.NumberFormat {
  const cached = formatterCache.get(key);
  if (cached) return cached;
  const created = factory();
  formatterCache.set(key, created);
  return created;
}

/** Размер кэша форматтеров — для unit-тестов. */
export function formatCacheSize(): number {
  return formatterCache.size;
}

/** Форматирует копейки в строку вида "1 234,50 ₽". */
export function formatMoney(
  cents: MoneyCents,
  currency: string = DEFAULT_CURRENCY,
  locale: string = DEFAULT_LOCALE,
): string {
  return getFormatter(`currency:${locale}:${currency}`, () => new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  })).format(cents / 100);
}

/** Форматирует копейки без символа валюты: "1 234,50". */
export function formatAmount(cents: MoneyCents, locale: string = DEFAULT_LOCALE): string {
  return getFormatter(`number:${locale}:dec2`, () => new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })).format(cents / 100);
}

/**
 * Конвертирует "12.34" / 12.34 в копейки (integer).
 * N9-1: без float-умножения — строковый разбор знаков:
 * дробная часть дополняется до 2 разрядов, третья цифра округляется half-up.
 * Числовой вход проходит через toFixed(2) (строковый разбор).
 */
const DECIMAL_RE = /^-?\d+([.,]\d+)?$/;

export function toCents(value: string | number): MoneyCents {
  let normalized: string;
  if (typeof value === 'number') {
    normalized = Number.isFinite(value) ? value.toFixed(2) : '0';
  } else {
    normalized = value.trim();
    if (!DECIMAL_RE.test(normalized)) return 0;
  }

  const negative = normalized.startsWith('-');
  const body = negative ? normalized.slice(1) : normalized;
  const separatorIndex = body.search(/[.,]/);
  const integerDigits = separatorIndex === -1 ? body : body.slice(0, separatorIndex);
  const fractionDigits = separatorIndex === -1 ? '' : body.slice(separatorIndex + 1);

  const fraction2 = (fractionDigits + '00').slice(0, 2);
  const thirdDigit = fractionDigits.charAt(2);
  let cents = Number(integerDigits) * 100 + Number(fraction2);
  if (thirdDigit >= '5') {
    cents += 1;
  }
  return negative ? -cents : cents;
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