import { describe, expect, it, vi } from 'vitest';
import { authApi } from '../../../app/services/api/endpoints/auth';
import type { BackendTokenPayload } from '../../../app/services/api/backend-types';
import type { ExpectedLoginRole } from '../../../app/types/domains/auth';

/**
 * Контракт POST /api/v1/auth/login: опциональное `expectedRole` в теле запроса.
 * Передаётся только когда роль экрана задана; без неё — легаси-вход.
 */
const { apiFetchMock, isMockModeMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  isMockModeMock: vi.fn(() => false),
}));

vi.mock('../../../app/services/api/http', () => ({ apiFetch: apiFetchMock }));
vi.mock('../../../app/services/mock/mockMode', () => ({ isMockMode: isMockModeMock }));

const TOKEN_PAYLOAD: BackendTokenPayload = {
  accessToken: 'access-token',
  user: {
    id: 'usr-1',
    name: 'Иван',
    email: 'owner@example.local',
    role: 'TENANT_OWNER',
    tenantId: 'tnt-1',
    tenantSlug: 'demo-shaurma',
    hasPassword: true,
  },
};

describe('authApi.login — expectedRole', () => {
  it('отправляет expectedRole в теле POST /auth/login', async () => {
    apiFetchMock.mockReset().mockResolvedValue(TOKEN_PAYLOAD);
    const roles: ExpectedLoginRole[] = [
      'SUPER_ADMIN',
      'TENANT_OWNER',
      'MANAGER',
      'STAFF',
      'COURIER',
      'CUSTOMER',
    ];
    for (const expectedRole of roles) {
      await authApi.login({ email: 'owner@example.local', password: 'password123', expectedRole });
      expect(apiFetchMock).toHaveBeenLastCalledWith('/auth/login', {
        method: 'POST',
        body: { email: 'owner@example.local', password: 'password123', expectedRole },
      });
    }
  });

  it('не добавляет expectedRole при легаси-входе', async () => {
    apiFetchMock.mockReset().mockResolvedValue(TOKEN_PAYLOAD);
    await authApi.login({ phone: '+79001234567', password: 'password123' });
    expect(apiFetchMock).toHaveBeenCalledWith('/auth/login', {
      method: 'POST',
      body: { phone: '+79001234567', password: 'password123' },
    });
  });
});
