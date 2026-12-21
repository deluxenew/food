import { describe, expect, it } from 'vitest';
import { platformRepository } from '../../../app/services/mock/repositories/platformRepository';
import { tenantRepository } from '../../../app/services/mock/repositories/tenantRepository';

/**
 * F-SA2: mock-паритет карточки тенанта — changePlan пишет тариф и в tenants,
 * и в subscriptions (backend tenants.changePlan), смена статуса/тарифа
 * даёт аудит-записи (tenant.suspended / plan.changed with from/to).
 */
describe('mock платформа — карточка тенанта (F-SA2)', () => {
  it('changePlan обновляет tenant.planId и подписку', async () => {
    await platformRepository.changePlan('costroma-grill', 'PREMIUM');

    const tenant = await tenantRepository.getBySlug('costroma-grill');
    expect(tenant.planId).toBe('PREMIUM');
    const subscriptions = await platformRepository.listSubscriptions();
    expect(subscriptions.find((item) => item.tenantSlug === 'costroma-grill')?.planId).toBe('PREMIUM');
  });

  it('changePlan пишет аудит plan.changed с from/to', async () => {
    await platformRepository.changePlan('demo-shaurma', 'FREE');

    const logs = await platformRepository.listAuditLogs();
    const entry = logs.find((log) => log.action === 'plan.changed' && log.meta?.['to'] === 'FREE');
    // demo-shaurma в мок-данных — BUSINESS (F-SA3).
    expect(entry?.meta).toEqual({ from: 'BUSINESS', to: 'FREE' });
  });

  it('setTenantStatus suspended пишет аудит tenant.suspended', async () => {
    await platformRepository.setTenantStatus('tn-1', 'suspended');

    const logs = await platformRepository.listAuditLogs();
    const entry = logs.find((log) => log.action === 'tenant.suspended' && log.targetId === 'tn-1');
    expect(entry?.meta).toEqual({ status: 'suspended' });
  });
});