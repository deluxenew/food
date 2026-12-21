import { describe, expect, it } from 'vitest';
import { platformRepository } from '../../../app/services/mock/repositories/platformRepository';
import { tenantRepository } from '../../../app/services/mock/repositories/tenantRepository';
import { MockApiError } from '../../../app/services/mock/mockMode';

/**
 * F-SA1: mock-паритет POST /platform/tenants — создание тенанта,
 * 409 при занятом slug, временный пароль (ownerEmail без ownerPassword),
 * аудит tenant.created и нулевая статистика у новых тенантов.
 */
describe('mock platformRepository.createTenant (F-SA1)', () => {
  it('создаёт тенант со статусом active и добавляет в список', async () => {
    const result = await platformRepository.createTenant({
      name: 'Юнит-точки',
      slug: 'unit-test-create',
      plan: 'BUSINESS',
    });

    expect(result.slug).toBe('unit-test-create');
    expect(result.planId).toBe('BUSINESS');
    expect(result.ownerUserId).toBeNull();
    expect(result.temporaryPassword).toBeNull();

    const tenant = await tenantRepository.getBySlug(result.slug);
    expect(tenant.status).toBe('active');
    expect(tenant.planId).toBe('BUSINESS');
  });

  it('занятый slug → MockApiError 409', async () => {
    await expect(
      platformRepository.createTenant({ name: 'Дубликат', slug: 'demo-shaurma', plan: 'FREE' }),
    ).rejects.toThrow(MockApiError);
  });

  it('ownerEmail без пароля → ownerUserId и temporaryPassword', async () => {
    const result = await platformRepository.createTenant({
      name: 'С владельцем',
      slug: 'unit-test-owner',
      plan: 'FREE',
      ownerEmail: 'unit-owner@shop.local',
    });

    expect(result.ownerUserId).toBe('usr-unit-owner');
    expect(result.temporaryPassword).toMatch(/^tmp-/);
  });

  it('ownerEmail с паролем → temporaryPassword null', async () => {
    const result = await platformRepository.createTenant({
      name: 'С паролем',
      slug: 'unit-test-password',
      plan: 'FREE',
      ownerEmail: 'unit-pass@shop.local',
      ownerPassword: 'secret-pass',
    });

    expect(result.ownerUserId).toBe('usr-unit-pass');
    expect(result.temporaryPassword).toBeNull();
  });

  it('после создания в аудите появляется tenant.created', async () => {
    await platformRepository.createTenant({ name: 'Аудит-точка', slug: 'unit-test-audit', plan: 'FREE' });

    const logs = await platformRepository.listAuditLogs();
    const entry = logs.find((log) => log.tenantSlug === 'unit-test-audit');
    expect(entry?.action).toBe('tenant.created');
    expect(entry?.meta).toEqual({ plan: 'FREE' });
  });

  it('новый тенант в summary получает нулевую статистику', async () => {
    await platformRepository.createTenant({ name: 'Стат-точка', slug: 'unit-test-stats', plan: 'FREE' });

    const summaries = await tenantRepository.listSummaries();
    const summary = summaries.find((item) => item.slug === 'unit-test-stats');
    expect(summary?.ordersCount30d).toBe(0);
    expect(summary?.revenue30d).toBe(0);
    // Известные сиды не задеты: demo-shaurma сохраняет 1240 (e2e-инвариант).
    expect(summaries.find((item) => item.slug === 'demo-shaurma')?.ordersCount30d).toBe(1240);
  });
});