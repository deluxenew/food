import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '../../../app/services/api/http';

// Сессия с accessToken — проверяем Authorization и поведение на 401.
vi.mock('../../../app/services/api/cookies', () => ({
  readSessionCookie: () => ({
    accessToken: 'access-token',
    refreshToken: 'refresh-token-1234567890',
    user: { id: 'u1', name: 'И', email: 'i@x.ru', phone: null, role: 'client', tenantSlug: null, hasPassword: true, avatarUrl: null, createdAt: '2026-01-01T00:00:00.000Z' },
    expiresAt: '2026-01-01T00:15:00.000Z',
  }),
  readTenantCookie: () => 'demo-shaurma',
  writeSessionCookie: vi.fn(),
  writeTenantCookie: vi.fn(),
}));

const fetchMock = vi.fn();

type Globals = typeof globalThis & {
  $fetch?: typeof fetchMock;
  useRuntimeConfig?: () => { public: { apiBaseUrl: string } };
};

const g = globalThis as Globals;

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({});
  g.$fetch = fetchMock;
  g.useRuntimeConfig = () => ({ public: { apiBaseUrl: 'http://backend.test/api/v1' } });
});

afterEach(() => {
  delete g.$fetch;
  delete g.useRuntimeConfig;
});

/**
 * P3-6: http — Authorization из cookie-сессии, приоритет tenantSlug,
 * валидация slug, построение query, нормализация ошибки.
 */

describe('http (сессия и заголовки)', () => {
  it('Authorization ставится из accessToken сессии', async () => {
    await apiFetch('/auth/me');
    const headers = fetchMock.mock.calls[0]![1]['headers'] as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer access-token');
  });

  it('явный tenantSlug переопределяет cookie', async () => {
    await apiFetch('/orders', { tenantSlug: 'second-tenant' });
    const headers = fetchMock.mock.calls[0]![1]['headers'] as Record<string, string>;
    expect(headers['X-Tenant-Slug']).toBe('second-tenant');
  });

  it('невалидный slug (заглавные буквы) не уходит в заголовок', async () => {
    await apiFetch('/orders', { tenantSlug: 'BAD SLUG!' });
    const headers = fetchMock.mock.calls[0]![1]['headers'] as Record<string, string>;
    expect(headers['X-Tenant-Slug']).toBeUndefined();
  });

  it('undefined/null query-параметры пропускаются, значения экранируются', async () => {
    await apiFetch('/orders', { query: { status: undefined, page: 2, tag: 'a b' } });
    const url = fetchMock.mock.calls[0]![0] as string;
    expect(url).toContain('page=2');
    expect(url).toContain('tag=a+b');
    expect(url).not.toContain('status');
  });

  it('401 на не-client не ретраится — ошибка нормализована в ApiError', async () => {
    fetchMock.mockRejectedValue({ status: 401, data: { error: { code: 'UNAUTHORIZED', message: 'Токен истёк' } } });
    await expect(apiFetch('/orders')).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('baseURL берётся из runtime config', async () => {
    await apiFetch('/orders');
    expect(fetchMock.mock.calls[0]![1]['baseURL']).toBe('http://backend.test/api/v1');
  });
});