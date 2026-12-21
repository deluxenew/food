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
  mapPlatformSettingRow: vi.fn(),
  mapPlatformTemplateRow: (row: { id: string }) => ({ id: `mapped-${row.id}` }),
  mapPlatformUserRow: vi.fn(),
  mapSubscriptionRow: vi.fn(),
  mapTenantRow: vi.fn(),
  mapTenantSummary: vi.fn(),
  toTenantStatus: vi.fn(),
}));

vi.mock('../../../app/services/mock/repositories/platformRepository', () => ({
  platformRepository: {
    listTemplates: vi.fn(),
    createTemplate: vi.fn(),
    updateTemplate: vi.fn(),
    deleteTemplate: vi.fn(),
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

const TEMPLATE_ROW = {
  id: 'tpl-1',
  slug: 'order_created',
  titleTemplate: 'Заказ №{{orderNumber}} принят',
  bodyTemplate: 'Ваш заказ №{{orderNumber}} принят.',
  channels: ['PUSH', 'EMAIL'],
  isActive: true,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const CREATE_BODY = {
  slug: 'order_created',
  titleTemplate: TEMPLATE_ROW.titleTemplate,
  bodyTemplate: TEMPLATE_ROW.bodyTemplate,
  channels: ['PUSH', 'EMAIL'] as ('PUSH' | 'EMAIL' | 'SMS')[],
};

beforeEach(() => {
  apiFetch.mockReset();
});

describe('platformApi.listTemplates — real-ветка (F-SA8)', () => {
  it('отправляет GET /platform/notification-templates и маппит строки', async () => {
    apiFetch.mockResolvedValue([TEMPLATE_ROW]);

    const result = await platformApi.listTemplates();

    expect(apiFetch).toHaveBeenCalledWith('/platform/notification-templates');
    expect(result).toEqual([{ id: 'mapped-tpl-1' }]);
  });
});

describe('platformApi.createTemplate — real-ветка (F-SA8)', () => {
  it('отправляет POST с телом create-request; isActive не задан — не отправляется', async () => {
    apiFetch.mockResolvedValue(TEMPLATE_ROW);

    await platformApi.createTemplate(CREATE_BODY);

    expect(apiFetch).toHaveBeenCalledWith('/platform/notification-templates', {
      method: 'POST',
      body: {
        slug: 'order_created',
        titleTemplate: TEMPLATE_ROW.titleTemplate,
        bodyTemplate: TEMPLATE_ROW.bodyTemplate,
        channels: ['PUSH', 'EMAIL'],
      },
    });
  });

  it('isActive задан — попадает в тело запроса', async () => {
    apiFetch.mockResolvedValue({ ...TEMPLATE_ROW, isActive: false });

    await platformApi.createTemplate({ ...CREATE_BODY, isActive: false });

    expect(apiFetch).toHaveBeenCalledWith('/platform/notification-templates', {
      method: 'POST',
      body: expect.objectContaining({ isActive: false }),
    });
  });
});

describe('platformApi.updateTemplate — real-ветка (F-SA8)', () => {
  it('отправляет PATCH /platform/notification-templates/:id с partial-телом', async () => {
    apiFetch.mockResolvedValue({ ...TEMPLATE_ROW, isActive: false });

    await platformApi.updateTemplate('tpl-1', { isActive: false });

    expect(apiFetch).toHaveBeenCalledWith('/platform/notification-templates/tpl-1', {
      method: 'PATCH',
      body: { isActive: false },
    });
  });
});

describe('platformApi.deleteTemplate — real-ветка (F-SA8)', () => {
  it('отправляет DELETE /platform/notification-templates/:id', async () => {
    apiFetch.mockResolvedValue({ id: 'tpl-1', deleted: true });

    await platformApi.deleteTemplate('tpl-1');

    expect(apiFetch).toHaveBeenCalledWith('/platform/notification-templates/tpl-1', { method: 'DELETE' });
  });
});