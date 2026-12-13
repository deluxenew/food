import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adsApi } from '../../../app/services/api/endpoints/ads';
import type { AdCampaign } from '../../../app/types/domains/ads';

const apiFetch = vi.fn();
const mapAdRow = vi.fn();

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

vi.mock('../../../app/services/mock/mockMode', () => ({
  isMockMode: () => false,
  simulateLatency: async () => {},
  MockNotFoundError: class MockNotFoundError extends Error {},
}));

vi.mock('../../../app/services/api/mappers', () => ({
  mapAdRow: (...args: unknown[]) => mapAdRow(...args),
  mapSlotAd: vi.fn(),
  toPlacement: vi.fn(),
}));

beforeEach(() => {
  apiFetch.mockReset();
  mapAdRow.mockReset();
  mapAdRow.mockReturnValue({ id: 'camp-1' } as AdCampaign);
});

describe('adsApi.list (P1-10)', () => {
  it('tenant-скоуп без tenantSlug падает с явной ошибкой', async () => {
    await expect(adsApi.list({ scope: 'tenant' })).rejects.toThrow('ADS_TENANT_SLUG_REQUIRED');
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('tenant-скоуп с tenantSlug шлёт заголовок тенанта и мапит со slug', async () => {
    apiFetch.mockResolvedValueOnce([{ id: 'row-1' }]);

    await adsApi.list({ scope: 'tenant', tenantSlug: 'demo-shaurma' });

    expect(apiFetch.mock.calls[0]![0]).toBe('/tenant/ads');
    expect(apiFetch.mock.calls[0]![1]).toMatchObject({ tenantSlug: 'demo-shaurma' });
    expect(mapAdRow).toHaveBeenCalledWith({ id: 'row-1' }, 'tenant', 'demo-shaurma');
  });

  it('platform-скоуп не требует tenantSlug и не шлёт его', async () => {
    apiFetch.mockResolvedValueOnce([{ id: 'row-1' }]);

    await adsApi.list({ scope: 'platform' });

    expect(apiFetch.mock.calls[0]![0]).toBe('/platform/ads');
    expect(apiFetch.mock.calls[0]![1]).toMatchObject({ tenantSlug: undefined });
    expect(mapAdRow).toHaveBeenCalledWith({ id: 'row-1' }, 'platform', null);
  });
});
