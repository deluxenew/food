import { describe, expect, it } from 'vitest';
import { formatBytes } from '../../../app/utils/format-bytes';

/**
 * formatBytes: читабельные размеры файлов (UI файлового менеджера).
 * Значения <1000 в юните «Б» — без разделителей разрядов (ru-RU
 * локалирует их неразрывным пробелом, в тесте не нормализуем).
 */
describe('formatBytes', () => {
  it('байты — целые, без дробной части', () => {
    expect(formatBytes(0)).toBe('0 Б');
    expect(formatBytes(512)).toBe('512 Б');
    expect(formatBytes(999)).toBe('999 Б');
  });

  it('КБ и выше — одна дробная цифра, русская локаль (запятая)', () => {
    expect(formatBytes(1024)).toBe('1,0 КБ');
    expect(formatBytes(1536)).toBe('1,5 КБ');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5,0 МБ');
    expect(formatBytes(1024 ** 3)).toBe('1,0 ГБ');
  });

  it('отрицательные и NaN → 0 Б', () => {
    expect(formatBytes(-5)).toBe('0 Б');
    expect(formatBytes(Number.NaN)).toBe('0 Б');
  });
});