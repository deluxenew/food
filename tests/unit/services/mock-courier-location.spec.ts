import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deliveryRepository } from '../../../app/services/mock/repositories/deliveryRepository';
import { courierRepository } from '../../../app/services/mock/repositories/courierRepository';
import type { AuthSession, AuthUser } from '../../../app/types/domains/auth';

/** R1.1d: mock-паритет чтения позиции курьера клиентом. */
const { readSessionCookieSpy } = vi.hoisted(() => ({ readSessionCookieSpy: vi.fn() }));
vi.mock('../../../app/services/api/cookies', () => ({
  readSessionCookie: readSessionCookieSpy,
  writeSessionCookie: vi.fn(),
}));

const store = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, String(value)),
});

const user: AuthUser = {
  id: 'usr-courier',
  name: 'Courier Demo',
  email: 'courier@demo.local',
  phone: '+79000000012',
  role: 'courier',
  tenantSlug: 'demo-shaurma',
  hasPassword: true,
  avatarUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  store.clear();
  readSessionCookieSpy.mockReset();
  readSessionCookieSpy.mockReturnValue({ accessToken: 'a', refreshToken: 'r', user, expiresAt: '' } satisfies AuthSession);
});

describe('deliveryRepository.getCourierLocation (R1.1d mock)', () => {
  it('демо-заказ в пути несёт точку; неизвестный заказ — null', async () => {
    expect((await deliveryRepository.getCourierLocation('ord-4'))?.orderId).toBe('ord-4');
    expect(await deliveryRepository.getCourierLocation('ord-unknown')).toBeNull();
  });

  it('опубликованная курьером точка перекрывает демо', async () => {
    const published = await courierRepository.publishLocation('mct-1', { lat: 55.76, lon: 37.62 });
    const read = await deliveryRepository.getCourierLocation(published.orderId);
    expect(read).toMatchObject({ orderId: 'ord-c1', lat: 55.76, lon: 37.62 });
  });
});
