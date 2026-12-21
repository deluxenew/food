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
  mapPlatformUserRow: (row: { id: string }) => ({ id: `mapped-${row.id}` }),
  mapSubscriptionRow: vi.fn(),
  mapTenantRow: vi.fn(),
  mapTenantSummary: vi.fn(),
  toTenantStatus: vi.fn(),
}));

vi.mock('../../../app/services/mock/repositories/platformRepository', () => ({
  platformRepository: {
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

const USER_ROW = {
  id: 'uuid-user-1',
  email: 'owner@shop.local',
  phone: null,
  name: 'Владелец',
  role: 'TENANT_OWNER',
  tenantId: 'uuid-tenant-1',
  tenantSlug: 'shop',
  tenantName: 'Магазин',
  isActive: true,
  lastLoginAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
};

beforeEach(() => {
  apiFetch.mockReset();
});

describe('platformApi.listUsers — real-ветка (F-SA4)', () => {
  it('отправляет GET /platform/users с фильтрами и маппит строки', async () => {
    apiFetch.mockResolvedValue([USER_ROW]);

    const result = await platformApi.listUsers({
      tenantId: 'uuid-tenant-1',
      role: 'TENANT_OWNER',
      isActive: true,
      search: 'owner',
      page: 1,
      pageSize: 50,
    });

    expect(apiFetch).toHaveBeenCalledWith('/platform/users', {
      query: {
        tenantId: 'uuid-tenant-1',
        role: 'TENANT_OWNER',
        isActive: true,
        search: 'owner',
        page: 1,
        pageSize: 50,
      },
    });
    expect(result).toEqual([{ id: 'mapped-uuid-user-1' }]);
  });
});

describe('platformApi.changeUserRole — real-ветка (F-SA4)', () => {
  it('отправляет PATCH /platform/users/:id/role', async () => {
    apiFetch.mockResolvedValue({ ...USER_ROW, role: 'MANAGER' });

    await platformApi.changeUserRole('uuid-user-1', 'MANAGER');

    expect(apiFetch).toHaveBeenCalledWith('/platform/users/uuid-user-1/role', {
      method: 'PATCH',
      body: { role: 'MANAGER' },
    });
  });
});

describe('platformApi.setUserStatus — real-ветка (F-SA4)', () => {
  it('отправляет PATCH /platform/users/:id/status', async () => {
    apiFetch.mockResolvedValue({ ...USER_ROW, isActive: false });

    await platformApi.setUserStatus('uuid-user-1', false);

    expect(apiFetch).toHaveBeenCalledWith('/platform/users/uuid-user-1/status', {
      method: 'PATCH',
      body: { isActive: false },
    });
  });
});

describe('platformApi.createOwner — real-ветка (F-SA4)', () => {
  it('отправляет POST /platform/tenants/:id/owner без password', async () => {
    apiFetch.mockResolvedValue({ user: USER_ROW, temporaryPassword: 'temp-secret' });

    const result = await platformApi.createOwner('uuid-tenant-1', { name: 'Владелец', email: 'owner@shop.local' });

    expect(apiFetch).toHaveBeenCalledWith('/platform/tenants/uuid-tenant-1/owner', {
      method: 'POST',
      body: { name: 'Владелец', email: 'owner@shop.local' },
    });
    expect(result).toEqual({ user: { id: 'mapped-uuid-user-1' }, temporaryPassword: 'temp-secret' });
  });

  it('пробрасывает password, когда задан', async () => {
    apiFetch.mockResolvedValue({ user: USER_ROW, temporaryPassword: null });

    await platformApi.createOwner('uuid-tenant-1', {
      name: 'Владелец',
      email: 'owner@shop.local',
      password: 'secret-pass',
    });

    expect(apiFetch.mock.calls[0]?.[1]).toMatchObject({
      body: { name: 'Владелец', email: 'owner@shop.local', password: 'secret-pass' },
    });
  });
});

describe('platformApi.inviteStaff — real-ветка (F-SA4)', () => {
  it('отправляет POST /platform/staff/invite без опциональных контактов', async () => {
    apiFetch.mockResolvedValue({ code: 'code-1', role: 'STAFF', expiresAt: '2026-12-28T10:00:00.000Z' });

    const result = await platformApi.inviteStaff({ tenantId: 'uuid-tenant-1', role: 'STAFF' });

    expect(apiFetch).toHaveBeenCalledWith('/platform/staff/invite', {
      method: 'POST',
      body: { tenantId: 'uuid-tenant-1', role: 'STAFF' },
    });
    expect(result).toEqual({ code: 'code-1', role: 'STAFF', expiresAt: '2026-12-28T10:00:00.000Z' });
  });

  it('пробрасывает email и phone, когда заданы', async () => {
    apiFetch.mockResolvedValue({ code: 'code-2', role: 'COURIER', expiresAt: '2026-12-28T10:00:00.000Z' });

    await platformApi.inviteStaff({
      tenantId: 'uuid-tenant-1',
      role: 'COURIER',
      email: 'courier@shop.local',
      phone: '+79000000000',
    });

    expect(apiFetch.mock.calls[0]?.[1]).toMatchObject({
      body: { tenantId: 'uuid-tenant-1', role: 'COURIER', email: 'courier@shop.local', phone: '+79000000000' },
    });
  });
});