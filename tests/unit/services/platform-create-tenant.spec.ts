import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformApi } from '../../../app/services/api/endpoints/platform';

const apiFetch = vi.fn();
const repoCreateTenant = vi.fn();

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
  mapSubscriptionRow: vi.fn(),
  mapTenantRow: vi.fn(),
  mapTenantSummary: vi.fn(),
  toTenantStatus: vi.fn(),
}));

vi.mock('../../../app/services/mock/repositories/platformRepository', () => ({
  platformRepository: {
    listTenants: vi.fn(),
    getTenant: vi.fn(),
    setTenantStatus: vi.fn(),
    createTenant: (...args: unknown[]) => repoCreateTenant(...args),
    listSubscriptions: vi.fn(),
    changePlan: vi.fn(),
    listAuditLogs: vi.fn(),
  },
}));

beforeEach(() => {
  apiFetch.mockReset();
  repoCreateTenant.mockReset();
});

describe('platformApi.createTenant — real-ветка (F-SA1)', () => {
  it('отправляет POST /platform/tenants без опциональных owner-полей', async () => {
    apiFetch.mockResolvedValue({
      tenant: { id: '11111111-1111-4111-8111-111111111111', slug: 'new-shop', name: 'Новый', plan: 'FREE' },
      ownerUserId: null,
      temporaryPassword: null,
    });

    const result = await platformApi.createTenant({ name: 'Новый', slug: 'new-shop', plan: 'FREE' });

    expect(apiFetch).toHaveBeenCalledWith('/platform/tenants', {
      method: 'POST',
      body: { name: 'Новый', slug: 'new-shop', plan: 'FREE' },
    });
    expect(result).toEqual({
      tenantId: '11111111-1111-4111-8111-111111111111',
      slug: 'new-shop',
      name: 'Новый',
      planId: 'FREE',
      ownerUserId: null,
      temporaryPassword: null,
    });
  });

  it('пробрасывает owner-поля и temporaryPassword из ответа backend', async () => {
    apiFetch.mockResolvedValue({
      tenant: { id: 'uuid-2', slug: 'owner-shop', name: 'С владельцем', plan: 'BASIC' },
      ownerUserId: 'uuid-owner',
      temporaryPassword: 'temp-secret',
    });

    const result = await platformApi.createTenant({
      name: 'С владельцем',
      slug: 'owner-shop',
      plan: 'BASIC',
      ownerEmail: 'owner@shop.local',
    });

    expect(apiFetch.mock.calls[0]?.[1]).toMatchObject({
      method: 'POST',
      body: { name: 'С владельцем', slug: 'owner-shop', plan: 'BASIC', ownerEmail: 'owner@shop.local' },
    });
    expect(result.ownerUserId).toBe('uuid-owner');
    expect(result.temporaryPassword).toBe('temp-secret');
  });
});