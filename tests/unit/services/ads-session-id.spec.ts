import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adsApi } from '../../../app/services/api/endpoints/ads';

const apiFetch = vi.fn();

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

vi.mock('../../../app/services/mock/mockMode', () => ({
  isMockMode: () => false,
}));

vi.mock('../../../app/services/api/mappers', () => ({
  mapSlotAd: vi.fn(),
  toPlacement: vi.fn(),
}));

beforeEach(() => {
  apiFetch.mockReset();
  apiFetch.mockResolvedValue([]);
});

/**
 * N9-9 (P3-7c): SSR-ветка adSessionId возвращает уникальную safeUUID() на
 * каждый вызов, а не общую константу 'ssr-fallback'. В vitest (node)
 * import.meta.client не определён → проверяется server-ветка.
 */
describe('adsApi.adSessionId SSR-ветка (N9-9 / P3-7c)', () => {
  it('два SSR-вызова получают РАЗНЫЕ sessionId, не общую константу', async () => {
    await adsApi.getSlotCampaigns('demo-shaurma', 'home-banner');
    await adsApi.getSlotCampaigns('demo-shaurma', 'home-banner');

    const options1 = apiFetch.mock.calls[0]?.[1] as { query?: { sessionId?: string } } | undefined;
    const options2 = apiFetch.mock.calls[1]?.[1] as { query?: { sessionId?: string } } | undefined;
    const id1 = options1?.query?.sessionId;
    const id2 = options2?.query?.sessionId;

    expect(id1).toBeTruthy();
    expect(id2).toBeTruthy();
    expect(id1).not.toBe('ssr-fallback');
    expect(id2).not.toBe('ssr-fallback');
    expect(id1).not.toBe(id2);
  });
});