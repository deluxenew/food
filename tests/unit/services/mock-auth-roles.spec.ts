import { describe, expect, it } from 'vitest';
import { authRepository } from '../../../app/services/mock/repositories/authRepository';

/**
 * N7: mock-правило ролей персонала — admin@ → platform_admin,
 * manager@ → tenant_manager (read-only настройки, e2e-покрытие),
 * прочие → tenant_owner. sessionStorage в node отсутствует — реестр
 * refresh-токенов молча пропускается (writeJson-страховка), логин работает.
 */
describe('mock authRepository.login — роли персонала (N7)', () => {
  it('admin@ → platform_admin', async () => {
    const session = await authRepository.login({ email: 'admin@platform.local', password: 'password' });
    expect(session.user.role).toBe('platform_admin');
  });

  it('manager@ → tenant_manager, привязан к demo-shaurma', async () => {
    const session = await authRepository.login({ email: 'manager@example.local', password: 'password' });
    expect(session.user.role).toBe('tenant_manager');
    expect(session.user.tenantSlug).toBe('demo-shaurma');
  });

  it('прочий персонал → tenant_owner', async () => {
    const session = await authRepository.login({ email: 'owner@example.local', password: 'password' });
    expect(session.user.role).toBe('tenant_owner');
    expect(session.user.tenantSlug).toBe('demo-shaurma');
  });

  it('staff@ → tenant_manager (STAFF прижат к tenant_manager в фронтенде)', async () => {
    const session = await authRepository.login({ email: 'staff@example.local', password: 'password' });
    expect(session.user.role).toBe('tenant_manager');
    expect(session.user.tenantSlug).toBe('demo-shaurma');
  });

  it('staff@example.local проходит expectedRole STAFF (экран входа сотрудника)', async () => {
    const session = await authRepository.login({
      email: 'staff@example.local',
      password: 'password',
      expectedRole: 'STAFF',
    });
    expect(session.user.role).toBe('tenant_manager');
  });
});