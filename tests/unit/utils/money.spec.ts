import { describe, expect, it } from 'vitest';
import { formatAmount, formatMoney, percentDelta, percentOf, sumCents, toCents } from '../../../app/utils/money';

function normalizeSpaces(value: string): string {
  return value.replace(/[\u00A0\u202F]/g, ' ');
}

describe('money utils', () => {
  it('toCents конвертирует строки и числа', () => {
    expect(toCents('12.34')).toBe(1234);
    expect(toCents('12,34')).toBe(1234);
    expect(toCents(12.34)).toBe(1234);
    expect(toCents('abc')).toBe(0);
  });

  it('toCents(N9-1): строковый разбор без float-умножения', () => {
    expect(toCents('250.00')).toBe(25000);
    expect(toCents('0.01')).toBe(1);
    expect(toCents('1.005')).toBe(101); // half-up по третьей цифре
    expect(toCents('-5')).toBe(-500);
    expect(toCents('')).toBe(0);
    expect(toCents(Number.NaN)).toBe(0);
    expect(toCents(Number.POSITIVE_INFINITY)).toBe(0);
    expect(toCents('1e3')).toBe(0); // экспонента не принимается
  });

  it('toCents округляет до копеек', () => {
    expect(toCents(9.999)).toBe(1000);
    expect(toCents(1.0049)).toBe(100);
  });

  it('sumCents складывает копейки', () => {
    expect(sumCents([100, 250, 650])).toBe(1000);
    expect(sumCents([])).toBe(0);
  });

  it('percentOf считает процент с округлением', () => {
    expect(percentOf(25000, 10)).toBe(2500);
    expect(percentOf(999, 10)).toBe(100);
  });

  it('percentDelta возвращает null при нулевой базе', () => {
    expect(percentDelta(100, 0)).toBeNull();
    expect(percentDelta(110, 100)).toBe(10);
    expect(percentDelta(90, 100)).toBe(-10);
  });

  it('formatAmount форматирует рубли без валюты', () => {
    expect(normalizeSpaces(formatAmount(123450))).toBe('1 234,50');
    expect(normalizeSpaces(formatAmount(0))).toBe('0,00');
  });

  it('formatMoney включает символ рубля', () => {
    expect(normalizeSpaces(formatMoney(25000))).toContain('250,00');
    expect(formatMoney(25000)).toContain('₽');
  });
});