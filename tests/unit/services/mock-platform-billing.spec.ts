import { describe, expect, it } from 'vitest';
import { paymentRepository } from '../../../app/services/mock/repositories/paymentRepository';
import { platformRepository } from '../../../app/services/mock/repositories/platformRepository';
import { MockNotFoundError } from '../../../app/services/mock/mockMode';

/**
 * F-SA5: mock-паритет подписок и инвойсов (B-SA2) — сид инвойсов,
 * фильтры, продление (+30 дней от max(now, renewsAt) + PENDING-инвойс),
 * смена статуса (даты не трогает) и аудит-записи subscription.renewed /
 * subscription.status_changed. Мутации внутри файла идут в порядке объявления.
 */
describe('mock платформа — подписки и инвойсы (F-SA5, B-SA2)', () => {
  it('сид инвойсов: demo-shaurma 2 PAID + 1 PENDING, costroma-grill 1 PENDING', async () => {
    const invoices = await paymentRepository.listInvoices();

    expect(invoices).toHaveLength(4);
    const demo = invoices.filter((item) => item.tenantSlug === 'demo-shaurma');
    const costroma = invoices.filter((item) => item.tenantSlug === 'costroma-grill');
    expect(demo.map((item) => item.status).sort()).toEqual(['PAID', 'PAID', 'PENDING']);
    expect(costroma.map((item) => item.status)).toEqual(['PENDING']);
    expect(invoices.every((item) => item.provider === 'mock')).toBe(true);
    // Суммы = цена тарифа подписки (копейки): BUSINESS 249 000, BASIC 99 000.
    expect(demo.every((item) => item.amount === 249_000)).toBe(true);
    expect(costroma.every((item) => item.amount === 99_000)).toBe(true);
    // Сортировка createdAt desc.
    const dates = invoices.map((item) => item.createdAt);
    expect(dates).toEqual([...dates].sort((a, b) => b.localeCompare(a)));
  });

  it('фильтры tenantId и status сужают список', async () => {
    const byTenant = await paymentRepository.listInvoices({ tenantId: 'tn-1' });
    expect(byTenant).toHaveLength(3);
    expect(byTenant.every((item) => item.tenantId === 'tn-1')).toBe(true);

    const byStatus = await paymentRepository.listInvoices({ status: 'PAID' });
    expect(byStatus).toHaveLength(2);
    expect(byStatus.every((item) => item.status === 'PAID')).toBe(true);

    const combined = await paymentRepository.listInvoices({ tenantId: 'tn-2', status: 'PENDING' });
    expect(combined).toHaveLength(1);
    expect(combined[0]?.tenantSlug).toBe('costroma-grill');
  });

  it('renewSubscription: +30 дней от max(now, renewsAt), статус active, PENDING-инвойс', async () => {
    const before = (await paymentRepository.listSubscriptions()).find((item) => item.id === 'sub-2');
    expect(before?.status).toBe('past_due');
    // Строка — живая ссылка (мутация in-place): фиксируем значение до renew.
    const renewsAt0 = before!.renewsAt;
    const beforeCount = (await paymentRepository.listInvoices()).length;

    const renewed = await paymentRepository.renewSubscription('sub-2');

    expect(renewed.status).toBe('active');
    const deltaMs = new Date(renewed.renewsAt).getTime() - new Date(renewsAt0).getTime();
    // renewsAt сида = now+3d → base = renewsAt → новый конец = старый + 30 дней.
    expect(deltaMs).toBeGreaterThanOrEqual(30 * 86_400_000);
    expect(deltaMs).toBeLessThan(30 * 86_400_000 + 60_000);

    const invoices = await paymentRepository.listInvoices();
    expect(invoices).toHaveLength(beforeCount + 1);
    const created = invoices.find((item) => item.subscriptionId === 'sub-2' && item.status === 'PENDING');
    expect(created?.amount).toBe(99_000);
    expect(created?.provider).toBe('mock');
    expect(created?.paidAt).toBeNull();
  });

  it('renewSubscription неизвестной подписки → MockNotFoundError', async () => {
    await expect(paymentRepository.renewSubscription('sub-nope')).rejects.toThrow(MockNotFoundError);
  });

  it('changeSubscriptionStatus: только статус, даты не трогает', async () => {
    const before = (await paymentRepository.listSubscriptions()).find((item) => item.id === 'sub-1');
    // Строка — живая ссылка: фиксируем значения до мутации.
    const renewsAt0 = before!.renewsAt;
    const planId0 = before!.planId;

    const updated = await paymentRepository.changeSubscriptionStatus('sub-1', 'CANCELLED');

    expect(updated.status).toBe('cancelled');
    expect(updated.renewsAt).toBe(renewsAt0);
    expect(updated.planId).toBe(planId0);
  });

  it('platformRepository.renewSubscription пишет аудит subscription.renewed', async () => {
    await platformRepository.renewSubscription('sub-1');

    const logs = await platformRepository.listAuditLogs();
    const entry = logs.find((log) => log.action === 'subscription.renewed');
    expect(entry?.targetType).toBe('subscription');
    expect(entry?.targetId).toBe('sub-1');
    expect(entry?.tenantSlug).toBe('demo-shaurma');
    expect(entry?.meta?.['renewsAt']).toBeTruthy();
  });

  it('platformRepository.changeSubscriptionStatus пишет аудит subscription.status_changed (from/to)', async () => {
    // sub-2 после renew (тест выше) — active; переводим в PAST_DUE.
    await platformRepository.changeSubscriptionStatus('sub-2', 'PAST_DUE');

    const logs = await platformRepository.listAuditLogs();
    const entry = logs.find((log) => log.action === 'subscription.status_changed' && log.targetId === 'sub-2');
    expect(entry?.meta).toEqual({ from: 'active', to: 'PAST_DUE' });
  });
});