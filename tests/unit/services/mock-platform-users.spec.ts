import { describe, expect, it } from 'vitest';
import { platformRepository } from '../../../app/services/mock/repositories/platformRepository';
import { MockApiError, MockNotFoundError } from '../../../app/services/mock/mockMode';

/**
 * F-SA4: mock-паритет B-SA1 — GET /platform/users (фильтры), смена роли/статуса
 * (инварианты self/last-owner/SUPER_ADMIN), создание владельца и кросс-тенантный
 * инвайт (конфликты 409 с details.field, 422 без контакта).
 */

async function expectMockError(
  promise: Promise<unknown>,
  status: number,
  messagePart?: string,
): Promise<MockApiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof MockApiError) {
      expect(error.status).toBe(status);
      if (messagePart) expect(error.message).toContain(messagePart);
      return error;
    }
    throw error;
  }
  throw new Error('Ожидалась MockApiError, но мутация прошла');
}

describe('mock platformRepository.listUsers (F-SA4)', () => {
  it('возвращает сид-пользователей с joined-тенантом', async () => {
    const rows = await platformRepository.listUsers();

    const admin = rows.find((row) => row.id === 'usr-admin');
    expect(admin?.role).toBe('SUPER_ADMIN');
    expect(admin?.tenantId).toBeNull();

    const owner = rows.find((row) => row.id === 'usr-owner-demo');
    expect(owner?.tenantSlug).toBe('demo-shaurma');
    expect(owner?.tenantName).toBe('Демо Шаурма');
  });

  it('фильтр tenantId оставляет только пользователей тенанта', async () => {
    const rows = await platformRepository.listUsers({ tenantId: 'tn-1' });

    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.tenantId === 'tn-1')).toBe(true);
    expect(rows.some((row) => row.id === 'usr-owner-costroma')).toBe(false);
  });

  it('фильтр role и isActive комбинируются', async () => {
    const staff = await platformRepository.listUsers({ role: 'STAFF' });
    expect(staff.map((row) => row.id).sort()).toEqual(['usr-staff-demo', 'usr-staff-old-demo']);

    const inactive = await platformRepository.listUsers({ role: 'STAFF', isActive: false });
    expect(inactive.map((row) => row.id)).toEqual(['usr-staff-old-demo']);
  });

  it('search ищет по email/name/phone (без учёта регистра)', async () => {
    const byEmail = await platformRepository.listUsers({ search: 'BOSS@COSTROMA' });
    expect(byEmail.map((row) => row.id)).toEqual(['usr-owner-costroma']);

    const byPhone = await platformRepository.listUsers({ search: '+79000000003' });
    expect(byPhone.map((row) => row.id)).toEqual(['usr-staff-demo']);
  });

  it('пагинация slice-ом (page/pageSize)', async () => {
    const page1 = await platformRepository.listUsers({ page: 1, pageSize: 3 });
    const page2 = await platformRepository.listUsers({ page: 2, pageSize: 3 });

    expect(page1).toHaveLength(3);
    expect(page2).toHaveLength(3);
    expect(page1.map((row) => row.id)).not.toContain(page2[0]?.id);
  });
});

describe('mock platformRepository.changeUserRole (F-SA4)', () => {
  it('меняет роль и пишет аудит user.role_changed', async () => {
    const updated = await platformRepository.changeUserRole('usr-manager-demo', 'STAFF');
    expect(updated.role).toBe('STAFF');

    const logs = await platformRepository.listAuditLogs();
    const entry = logs.find((log) => log.action === 'user.role_changed' && log.targetId === 'usr-manager-demo');
    expect(entry?.meta).toMatchObject({ after: { role: 'STAFF' } });
  });

  it('собственная роль → MockApiError 409', async () => {
    await expectMockError(platformRepository.changeUserRole('usr-admin', 'MANAGER'), 409, 'собственную роль');
  });

  it('понижение последнего владельца точки → 409', async () => {
    // usr-owner-demo — единственный активный TENANT_OWNER demo-shaurma в сиде.
    await expectMockError(platformRepository.changeUserRole('usr-owner-demo', 'STAFF'), 409, 'последнего владельца');
  });

  it('несуществующий пользователь → MockNotFoundError', async () => {
    await expect(platformRepository.changeUserRole('usr-nope', 'STAFF')).rejects.toThrow(MockNotFoundError);
  });
});

describe('mock platformRepository.setUserStatus (F-SA4)', () => {
  it('реактивирует и пишет аудит user.reactivated', async () => {
    const updated = await platformRepository.setUserStatus('usr-staff-old-demo', true);
    expect(updated.isActive).toBe(true);

    const logs = await platformRepository.listAuditLogs();
    expect(logs.some((log) => log.action === 'user.reactivated' && log.targetId === 'usr-staff-old-demo')).toBe(true);
  });

  it('деактивация себя → 409', async () => {
    await expectMockError(platformRepository.setUserStatus('usr-admin', false), 409, 'себя');
  });

  it('деактивация последнего владельца точки → 409', async () => {
    await expectMockError(platformRepository.setUserStatus('usr-owner-costroma', false), 409, 'последнего владельца');
  });
});

describe('mock platformRepository.createOwner (F-SA4)', () => {
  it('создаёт владельца без пароля: temporaryPassword и аудит owner.created', async () => {
    const tenant = await platformRepository.createTenant({ name: 'Юнит-владелец', slug: 'unit-owner-target', plan: 'FREE' });

    const result = await platformRepository.createOwner(tenant.tenantId, {
      name: 'Новый владелец',
      email: 'unit-owner@shop.local',
    });

    expect(result.temporaryPassword).toMatch(/^tmp-/);
    expect(result.user.role).toBe('TENANT_OWNER');
    expect(result.user.email).toBe('unit-owner@shop.local');
    expect(result.user.tenantSlug).toBe('unit-owner-target');

    const logs = await platformRepository.listAuditLogs();
    expect(logs.some((log) => log.action === 'owner.created' && log.targetId === result.user.id)).toBe(true);
  });

  it('с паролем → temporaryPassword null', async () => {
    const tenant = await platformRepository.createTenant({ name: 'Юнит-пароль', slug: 'unit-owner-pass', plan: 'FREE' });

    const result = await platformRepository.createOwner(tenant.tenantId, {
      name: 'С паролем',
      email: 'unit-owner-pass@shop.local',
      password: 'secret-pass',
    });

    expect(result.temporaryPassword).toBeNull();
  });

  it('занятый email → 409 с details.field=email', async () => {
    const tenant = await platformRepository.createTenant({ name: 'Юнит-конфликт', slug: 'unit-owner-busy', plan: 'FREE' });

    const error = await expectMockError(
      platformRepository.createOwner(tenant.tenantId, { name: 'Дубликат', email: 'owner@example.local' }),
      409,
      'Email уже зарегистрирован',
    );
    expect(error.details).toEqual({ field: 'email' });
  });

  it('тенант с активным владельцем → 409', async () => {
    await expectMockError(
      platformRepository.createOwner('tn-1', { name: 'Второй', email: 'second-owner@shop.local' }),
      409,
      'уже есть активный владелец',
    );
  });

  it('короткий пароль → 422', async () => {
    const tenant = await platformRepository.createTenant({ name: 'Юнит-короткий', slug: 'unit-owner-short', plan: 'FREE' });

    await expectMockError(
      platformRepository.createOwner(tenant.tenantId, { name: 'Короткий', email: 'unit-short@shop.local', password: '123' }),
      422,
      'минимум 8',
    );
  });

  it('тенант не найден → MockNotFoundError', async () => {
    await expect(
      platformRepository.createOwner('tn-999', { name: 'Кто', email: 'who@shop.local' }),
    ).rejects.toThrow(MockNotFoundError);
  });
});

describe('mock platformRepository.inviteStaff (F-SA4)', () => {
  it('создаёт инвайт с кодом и TTL 7 дней + аудит staff.invited', async () => {
    const tenant = await platformRepository.createTenant({ name: 'Юнит-инвайт', slug: 'unit-invite-target', plan: 'FREE' });

    const result = await platformRepository.inviteStaff({
      tenantId: tenant.tenantId,
      role: 'MANAGER',
      email: 'unit-invite@shop.local',
    });

    expect(result.code).toMatch(/^mock-invite-/);
    expect(result.role).toBe('MANAGER');
    expect(new Date(result.expiresAt).getTime()).toBeGreaterThan(Date.now() + 6 * 86_400_000);

    const logs = await platformRepository.listAuditLogs();
    expect(logs.some((log) => log.action === 'staff.invited' && log.tenantSlug === 'unit-invite-target')).toBe(true);
  });

  it('без email и телефона → 422', async () => {
    const tenant = await platformRepository.createTenant({ name: 'Юнит-без-контакта', slug: 'unit-invite-empty', plan: 'FREE' });

    await expectMockError(platformRepository.inviteStaff({ tenantId: tenant.tenantId, role: 'STAFF' }), 422, 'email или телефон');
  });

  it('невалидный телефон → 422', async () => {
    const tenant = await platformRepository.createTenant({ name: 'Юнит-телефон', slug: 'unit-invite-phone', plan: 'FREE' });

    await expectMockError(
      platformRepository.inviteStaff({ tenantId: tenant.tenantId, role: 'COURIER', phone: '+123' }),
      422,
      'телефон',
    );
  });

  it('занятый email → 409 с details.field=email', async () => {
    const tenant = await platformRepository.createTenant({ name: 'Юнит-занятый', slug: 'unit-invite-busy', plan: 'FREE' });

    const error = await expectMockError(
      platformRepository.inviteStaff({ tenantId: tenant.tenantId, role: 'STAFF', email: 'client@example.local' }),
      409,
      'Email уже зарегистрирован',
    );
    expect(error.details).toEqual({ field: 'email' });
  });

  it('тенант не найден → MockNotFoundError', async () => {
    await expect(
      platformRepository.inviteStaff({ tenantId: 'tn-999', role: 'STAFF', email: 'x@shop.local' }),
    ).rejects.toThrow(MockNotFoundError);
  });
});