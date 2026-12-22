/**
 * Юнит: S7 — safeExternalUrl (фильтр URL для href).
 * Пропускает внутренние relative-маршруты и http/https;
 * javascript:/data:/protocol-relative → null (stored XSS-векторы).
 */
import { describe, expect, it } from 'vitest';
import { safeExternalUrl } from '../../../app/utils/safe-url';

describe('safeExternalUrl', () => {
  it('http/https абсолютные — проходят как есть', () => {
    expect(safeExternalUrl('https://example.com/promo')).toBe('https://example.com/promo');
    expect(safeExternalUrl('http://cdn.example.com/img.png')).toBe('http://cdn.example.com/img.png');
    expect(safeExternalUrl('HTTPS://EXAMPLE.COM')).toBe('HTTPS://EXAMPLE.COM');
  });

  it('javascript:/data:/vbscript: — отклоняются (XSS)', () => {
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('JaVaScRiPt:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeExternalUrl('vbscript:msgbox(1)')).toBeNull();
    expect(safeExternalUrl('file:///etc/passwd')).toBeNull();
  });

  it('внутренний relative-маршрут — проходит (mock-кампании ведут на роуты)', () => {
    expect(safeExternalUrl('/client/menu')).toBe('/client/menu');
    expect(safeExternalUrl('/client/menu/combo-sitny')).toBe('/client/menu/combo-sitny');
  });

  it('protocol-relative //host и /\\host — отклоняются', () => {
    expect(safeExternalUrl('//evil.com')).toBeNull();
    expect(safeExternalUrl('/\\evil.com')).toBeNull();
  });

  it('мусор/пустота/null/undefined — null', () => {
    expect(safeExternalUrl('not a url')).toBeNull();
    expect(safeExternalUrl('   ')).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
  });
});