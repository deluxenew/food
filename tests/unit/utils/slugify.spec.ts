import { describe, expect, it } from 'vitest';
import { isValidMenuSlug, slugify } from '../../../app/utils/slugify';

/**
 * Slug для сущностей меню должен проходить backend-regex
 * /^[a-z0-9][a-z0-9-]{0,98}[a-z0-9]$/ (длина 2–100).
 */
describe('slugify', () => {
  it('кириллица → латиница (транслит)', () => {
    expect(slugify('Шаурма Курка')).toBe('shaurma-kurka');
    expect(slugify('Доны с курицей')).toBe('dony-s-kuritsey');
  });

  it('пунктуация и регистр схлопываются в дефисы', () => {
    expect(slugify('Drinks & Sauces!')).toBe('drinks-sauces');
    expect(slugify('  COMBO   MENU  ')).toBe('combo-menu');
    expect(slugify('Шаурма — классика')).toBe('shaurma-klassika');
  });

  it('нечего слатить → пустая строка', () => {
    expect(slugify('!!!')).toBe('');
    expect(slugify('   ')).toBe('');
    expect(slugify('')).toBe('');
  });

  it('длина 2–100 (backend-контракт)', () => {
    expect(slugify('a')).toBe(''); // 1 символ — невалидно
    expect(slugify('я')).toBe('ya'); // 2 символа — валидно
    expect(slugify('x'.repeat(150))).toHaveLength(100);
    expect(slugify('x'.repeat(150), 50)).toHaveLength(50);
  });

  it('обрезка не оставляет дефис на конце', () => {
    // 98 символов + дефис на границе отсечения → после slice хвостовой '-' срезан.
    const input = `${'a'.repeat(98)}-bc`;
    const result = slugify(input, 99);
    expect(result.endsWith('-')).toBe(false);
    expect(result).toBe('a'.repeat(98));
  });
});

describe('isValidMenuSlug', () => {
  it('валидные slug', () => {
    expect(isValidMenuSlug('ok')).toBe(true);
    expect(isValidMenuSlug('shaurma-kurka')).toBe(true);
    expect(isValidMenuSlug('a1')).toBe(true);
    expect(isValidMenuSlug('x'.repeat(100))).toBe(true);
  });

  it('невалидные slug', () => {
    expect(isValidMenuSlug('')).toBe(false);
    expect(isValidMenuSlug('o')).toBe(false); // слишком короткий
    expect(isValidMenuSlug('x'.repeat(101))).toBe(false); // слишком длинный
    expect(isValidMenuSlug('-ok')).toBe(false); // дефис в начале
    expect(isValidMenuSlug('ok-')).toBe(false); // дефис в конце
    expect(isValidMenuSlug('ok_ok')).toBe(false); // подчёркивание
    expect(isValidMenuSlug('ok ok')).toBe(false); // пробел
    expect(isValidMenuSlug('шаурма')).toBe(false); // кириллица
  });
});