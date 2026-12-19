import { beforeEach, describe, expect, it, vi } from 'vitest';
import { courierRepository } from '../../../app/services/mock/repositories/courierRepository';
import type { AuthSession, AuthUser } from '../../../app/types/domains/auth';

/**
 * R1.1b: mock-паритет кабинета курьера (backend R1.1a):
 * лента — свои + свободные WAITING; деталь чужая → 404; accept занятой → 409;
 * цепочка статусов; earnings по своим DELIVERED за период.
 */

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

function courierUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'usr-courier',
    name: 'Courier Demo',
    email: 'courier@demo.local',
    phone: '+79000000012',
    role: 'courier',
    tenantSlug: 'demo-shaurma',
    hasPassword: true,
    avatarUrl: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function withSession(user: AuthUser): AuthSession {
  return { accessToken: 'a', refreshToken: 'r-1', user, expiresAt: '' };
}

async function expectMockError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as Error & { code: string; status?: number };
  }
  throw new Error('Ожидалась ошибка mock-репозитория');
}

beforeEach(() => {
  store.clear();
  readSessionCookieSpy.mockReset();
  readSessionCookieSpy.mockReturnValue(withSession(courierUser()));
});

describe('courierRepository (R1.1b mock-паритет)', () => {
  it('лента: свои задания + свободные WAITING, чужие назначенные скрыты', async () => {
    const tasks = await courierRepository.listTasks();
    const ids = tasks.map((t) => t.deliveryId);
    expect(ids).toContain('mct-1'); // своё ASSIGNED
    expect(ids).toContain('mct-3'); // свободное WAITING
    expect(ids).toContain('mct-5'); // своё DELIVERED
    expect(ids).not.toContain('mct-4'); // чужое ASSIGNED
  });

  it('деталь своей доставки содержит history; чужая → 404', async () => {
    const detail = await courierRepository.detail('mct-1');
    expect(detail.deliveryId).toBe('mct-1');
    expect(detail.history?.[0]?.status).toBe('waiting');

    const error = await expectMockError(courierRepository.detail('mct-4'));
    expect(error.status).toBe(404);
    expect(error.code).toBe('NOT_FOUND');
  });

  it('accept свободного WAITING → ASSIGNED себе; повторный accept → 409', async () => {
    const accepted = await courierRepository.accept('mct-3');
    expect(accepted.status).toBe('assigned');
    const error = await expectMockError(courierRepository.accept('mct-3'));
    expect(error.status).toBe(409);
  });

  it('цепочка статусов: assigned→picked_up→delivering→delivered; прыжок → 409', async () => {
    const jump = await expectMockError(courierRepository.updateStatus('mct-1', 'delivered'));
    expect(jump.status).toBe(409);
    expect(jump.code).toBe('ORDER_INVALID_TRANSITION');

    expect((await courierRepository.updateStatus('mct-1', 'picked_up')).status).toBe('picked_up');
    expect((await courierRepository.updateStatus('mct-1', 'delivering')).status).toBe('delivering');
    expect((await courierRepository.updateStatus('mct-1', 'delivered')).status).toBe('delivered');
  });

  it('статус чужой доставки → 404', async () => {
    const error = await expectMockError(courierRepository.updateStatus('mct-4', 'picked_up'));
    expect(error.status).toBe(404);
  });

  it('earnings: только свои DELIVERED за период; from>to → 422', async () => {
    const res = await courierRepository.earnings();
    expect(res.deliveriesCount).toBe(1); // сид mct-5
    expect(res.totalTariff).toBe(15000);
    expect(res.totalTips).toBe(0);
    expect(res.total).toBe(15000);

    const error = await expectMockError(courierRepository.earnings('2099-01-01', '2020-01-01'));
    expect(error.status).toBe(422);
  });

  it('earnings после доставки принятой задачи увеличивается', async () => {
    await courierRepository.accept('mct-3');
    await courierRepository.updateStatus('mct-3', 'picked_up');
    await courierRepository.updateStatus('mct-3', 'delivering');
    await courierRepository.updateStatus('mct-3', 'delivered');
    const res = await courierRepository.earnings();
    expect(res.deliveriesCount).toBe(2);
    expect(res.totalTariff).toBe(15000 + 18000);
  });
});

describe('courierRepository.publishLocation (R1.1d mock)', () => {
  it('активная своя задача: точка сохраняется по orderId', async () => {
    const point = await courierRepository.publishLocation('mct-1', { lat: 55.751, lon: 37.601 });
    expect(point).toMatchObject({ orderId: 'ord-c1', lat: 55.751, lon: 37.601 });
    expect(point.recordedAt).toBeTruthy();
  });

  it('чужая/завершённая задача → 404/409; невалидные координаты → 422', async () => {
    expect((await expectMockError(courierRepository.publishLocation('mct-4', { lat: 1, lon: 1 }))).status).toBe(404);
    expect((await expectMockError(courierRepository.publishLocation('mct-5', { lat: 1, lon: 1 }))).status).toBe(409);
    expect((await expectMockError(courierRepository.publishLocation('mct-1', { lat: 99, lon: 1 }))).status).toBe(422);
  });
});
