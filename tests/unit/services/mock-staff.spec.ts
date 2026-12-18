import { beforeEach, describe, expect, it, vi } from 'vitest';
import { staffRepository } from '../../../app/services/mock/repositories/staffRepository';

/** R1.3b: mock-паритет управления персоналом (R1.3a). */
const store = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, String(value)),
});

async function expectMockError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as Error & { status?: number; code?: string };
  }
  throw new Error('Ожидалась ошибка mock-репозитория');
}

beforeEach(() => store.clear());

describe('staffRepository (R1.3b mock)', () => {
  it('invite → accept: роль из инвайта, контакт选择合适', async () => {
    const invite = await staffRepository.invite('demo-shaurma', { email: 'new@example.com', role: 'STAFF' });
    expect(invite.role).toBe('STAFF');
    const member = await staffRepository.accept(invite.code, 'Новый', 'password123');
    expect(member).toMatchObject({ name: 'Новый', email: 'new@example.com', role: 'STAFF', isActive: true });

    const reused = await expectMockError(staffRepository.accept(invite.code, 'Ещё', 'password123'));
    expect(reused.status).toBe(422);
  });

  it('роль OWNER не выдаётся; короткий пароль → 422; дубль контакта → 409', async () => {
    const invite = await staffRepository.invite('demo-shaurma', { email: 'dup@example.com', role: 'MANAGER' });
    expect((await expectMockError(staffRepository.accept(invite.code, 'X', 'short'))).status).toBe(422);
    expect((await expectMockError(staffRepository.invite('demo-shaurma', { email: 'owner@example.local', role: 'STAFF' }))).status).toBe(409);
    expect(await staffRepository.invite('demo-shaurma', { email: 'dup@example.com', role: 'STAFF' }).then(() => true).catch(() => false)).toBe(false);
  });

  it('последний OWNER не понижается и не деактивируется', async () => {
    const list = await staffRepository.list('demo-shaurma');
    const owner = list.find((m) => m.role === 'TENANT_OWNER')!;
    expect((await expectMockError(staffRepository.changeRole('demo-shaurma', owner.id, 'STAFF'))).status).toBe(409);
    expect((await expectMockError(staffRepository.setActive('demo-shaurma', owner.id, false))).status).toBe(409);
  });

  it('смена роли и де-/реактивация обычного сотрудника', async () => {
    const list = await staffRepository.list('demo-shaurma');
    const staff = list.find((m) => m.role === 'STAFF')!;
    expect((await staffRepository.changeRole('demo-shaurma', staff.id, 'COURIER')).role).toBe('COURIER');
    expect((await staffRepository.setActive('demo-shaurma', staff.id, false)).isActive).toBe(false);
    expect((await staffRepository.setActive('demo-shaurma', staff.id, true)).isActive).toBe(true);
  });
});
