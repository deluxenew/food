import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformApi } from '../../../app/services/api/endpoints/platform';

const apiFetch = vi.fn();

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

vi.mock('../../../app/services/mock/mockMode', () => ({
  isMockMode: () => false,
  simulateLatency: async () => {},
  MockNotFoundError: class MockNotFoundError extends Error {},
  MockApiError: class MockApiError extends Error {},
}));

vi.mock('../../../app/services/api/mappers', () => ({
  mapAuditRow: vi.fn(),
  mapPlatformSettingRow: (row: { key: string }) => ({ key: `mapped-${row.key}` }),
  mapPlatformUserRow: vi.fn(),
  mapSubscriptionRow: vi.fn(),
  mapTenantRow: vi.fn(),
  mapTenantSummary: vi.fn(),
  toTenantStatus: vi.fn(),
}));

vi.mock('../../../app/services/mock/repositories/platformRepository', () => ({
  platformRepository: {
    listSettings: vi.fn(),
    getSetting: vi.fn(),
    setSetting: vi.fn(),
    deleteSetting: vi.fn(),
    listUsers: vi.fn(),
    changeUserRole: vi.fn(),
    setUserStatus: vi.fn(),
    createOwner: vi.fn(),
    inviteStaff: vi.fn(),
    listTenants: vi.fn(),
    getTenant: vi.fn(),
    setTenantStatus: vi.fn(),
    createTenant: vi.fn(),
    listSubscriptions: vi.fn(),
    changePlan: vi.fn(),
    listAuditLogs: vi.fn(),
  },
}));

const SETTING_ROW = {
  key: 'billing.currency',
  value: 'RUB',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

beforeEach(() => {
  apiFetch.mockReset();
});

describe('platformApi.listSettings — real-ветка (F-SA6)', () => {
  it('отправляет GET /platform/settings и маппит строки', async () => {
    apiFetch.mockResolvedValue([SETTING_ROW]);

    const result = await platformApi.listSettings();

    expect(apiFetch).toHaveBeenCalledWith('/platform/settings');
    expect(result).toEqual([{ key: 'mapped-billing.currency' }]);
  });
});

describe('platformApi.getSetting — real-ветка (F-SA6)', () => {
  it('отправляет GET /platform/settings/:key', async () => {
    apiFetch.mockResolvedValue(SETTING_ROW);

    await platformApi.getSetting('billing.currency');

    expect(apiFetch).toHaveBeenCalledWith('/platform/settings/billing.currency');
  });
});

describe('platformApi.setSetting — real-ветка (F-SA6)', () => {
  it('отправляет PATCH /platform/settings/:key с телом {value}', async () => {
    apiFetch.mockResolvedValue({ ...SETTING_ROW, value: 'USD' });

    await platformApi.setSetting('billing.currency', 'USD');

    expect(apiFetch).toHaveBeenCalledWith('/platform/settings/billing.currency', {
      method: 'PATCH',
      body: { value: 'USD' },
    });
  });
});

describe('platformApi.deleteSetting — real-ветка (F-SA6)', () => {
  it('отправляет DELETE /platform/settings/:key', async () => {
    apiFetch.mockResolvedValue({ key: 'billing.currency', deleted: true });

    await platformApi.deleteSetting('billing.currency');

    expect(apiFetch).toHaveBeenCalledWith('/platform/settings/billing.currency', { method: 'DELETE' });
  });
});