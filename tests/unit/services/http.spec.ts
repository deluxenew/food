import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, apiFetchList } from '../../../app/services/api/http';

vi.mock('../../../app/services/api/cookies', () => ({
  readSessionCookie: () => null,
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
  g.useRuntimeConfig = () => ({ public: { apiBaseUrl: 'http://backend.test' } });
});

afterEach(() => {
  delete g.$fetch;
  delete g.useRuntimeConfig;
});

describe('http (P2-5)', () => {
  it('таймаут по умолчанию 15s, кастомный timeoutMs переопределяет', async () => {
    await apiFetch('/orders');
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ timeout: 15_000 });

    await apiFetch('/orders', { timeoutMs: 3000 });
    expect(fetchMock.mock.calls[1]![1]).toMatchObject({ timeout: 3000 });
  });

  it('signal отмены прокидывается в $fetch', async () => {
    const controller = new AbortController();
    await apiFetch('/orders', { signal: controller.signal });
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ signal: controller.signal });
  });

  it('X-Request-ID присутствует и уникален на каждый запрос', async () => {
    await apiFetch('/orders');
    await apiFetch('/orders');

    const first = fetchMock.mock.calls[0]![1]['headers'] as Record<string, string>;
    const second = fetchMock.mock.calls[1]![1]['headers'] as Record<string, string>;
    expect(first['X-Request-ID']).toMatch(/^[0-9a-f-]{36}$/);
    expect(second['X-Request-ID']).not.toBe(first['X-Request-ID']);
  });

  it('X-Tenant-Slug ставится из cookie', async () => {
    await apiFetch('/orders');
    const headers = fetchMock.mock.calls[0]![1]['headers'] as Record<string, string>;
    expect(headers['X-Tenant-Slug']).toBe('demo-shaurma');
  });

  it('apiFetch разворачивает конверт {data}', async () => {
    fetchMock.mockResolvedValue({ data: { id: 'o1' } });
    const result = await apiFetch<{ id: string }>('/orders/o1');
    expect(result).toEqual({ id: 'o1' });
  });

  it('apiFetchList отдаёт items + meta', async () => {
    fetchMock.mockResolvedValue({ data: [{ id: 'o1' }, { id: 'o2' }], meta: { page: 1, hasMore: true } });

    const result = await apiFetchList<{ id: string }>('/orders');

    expect(result.items).toHaveLength(2);
    expect(result.meta).toEqual({ page: 1, hasMore: true });
  });

  it('apiFetchList без meta — пустой meta, items из массива', async () => {
    fetchMock.mockResolvedValue([{ id: 'o1' }]);

    const result = await apiFetchList<{ id: string }>('/orders');

    expect(result.items).toEqual([{ id: 'o1' }]);
    expect(result.meta).toEqual({});
  });

  it('S3: credentials include — браузер прикладывает httpOnly-cookie refresh_token', async () => {
    await apiFetch('/orders');
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ credentials: 'include' });
  });

  it('S3: X-Requested-With — CSRF-защита cookie-эндпоинтов backend', async () => {
    await apiFetch('/orders');
    await apiFetch('/auth/logout', { method: 'POST' });
    const first = fetchMock.mock.calls[0]![1]['headers'] as Record<string, string>;
    const second = fetchMock.mock.calls[1]![1]['headers'] as Record<string, string>;
    expect(first['X-Requested-With']).toBe('XMLHttpRequest');
    expect(second['X-Requested-With']).toBe('XMLHttpRequest');
  });

  it('N8+R3-1: GET — retry 1 + явный retryStatusCodes/retryDelay; мутации — retry 0', async () => {
    await apiFetch('/orders');
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({
      retry: 1,
      retryStatusCodes: [408, 429, 500, 502, 503, 504],
      retryDelay: 300,
    });

    await apiFetch('/orders', { method: 'POST' });
    expect(fetchMock.mock.calls[1]![1]).toMatchObject({ retry: 0 });
    // Мутации не несут retry-политику идемпотентных запросов.
    expect(fetchMock.mock.calls[1]![1]).not.toHaveProperty('retryStatusCodes');

    await apiFetch('/orders/o1', { method: 'PATCH' });
    expect(fetchMock.mock.calls[2]![1]).toMatchObject({ retry: 0 });

    await apiFetch('/orders/o1', { method: 'DELETE' });
    expect(fetchMock.mock.calls[3]![1]).toMatchObject({ retry: 0 });

    await apiFetch('/orders/o1', { method: 'HEAD' });
    expect(fetchMock.mock.calls[4]![1]).toMatchObject({ retry: 1, retryDelay: 300 });
  });
});
