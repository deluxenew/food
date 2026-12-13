import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeUUID } from '../../../app/utils/uuid';

describe('safeUUID', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('использует crypto.randomUUID при доступности', () => {
    const value = safeUUID();
    expect(value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  });

  it('fallback без crypto.randomUUID — непустая уникальная строка', () => {
    vi.stubGlobal('crypto', {});
    const a = safeUUID();
    const b = safeUUID();
    expect(a.length).toBeGreaterThan(8);
    expect(a).not.toBe(b);
    expect(a.startsWith('id-')).toBe(true);
  });

  it('fallback без crypto целиком', () => {
    vi.stubGlobal('crypto', undefined);
    expect(safeUUID().startsWith('id-')).toBe(true);
  });
});