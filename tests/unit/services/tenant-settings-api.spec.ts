import { describe, expect, it, vi } from 'vitest';
import { tenantsApi } from '../../../app/services/api/endpoints/tenants';
import { tenantRepository } from '../../../app/services/mock/repositories/tenantRepository';
import { findTenantBySlug } from '../../../app/services/mock/data/tenants';
import { emptySettingsForm, settingsPatchFromForm } from '../../../app/utils/tenant-settings';

vi.mock('../../../app/services/mock/mockMode', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../app/services/mock/mockMode')>();
  return { ...actual, isMockMode: () => true };
});

/**
 * P3-3: сохранение настроек тенанта (mock-ветка).
 * Репозиторий мутурирует данные — после теста состояние возвращаем.
 */
describe('tenantsApi.updateSettings (mock)', () => {
  it('мутирует брендинг, часы и зоны тенанта', async () => {
    const before = findTenantBySlug('demo-shaurma');
    expect(before).toBeDefined();
    const snapshot = before ? JSON.parse(JSON.stringify(before)) : null;

    try {
      const form = emptySettingsForm();
      form.primaryColor = '#112233';
      form.zones.push({ id: 'dz-new', name: 'Юг', deliveryFeeRub: '200', minOrderRub: '700', estimatedMinutes: '50' });
      const updated = await tenantsApi.updateSettings('demo-shaurma', settingsPatchFromForm(form));

      expect(updated.branding.primaryColor).toBe('#112233');
      expect(updated.deliveryZones).toHaveLength(1);
      expect(updated.deliveryZones[0]?.deliveryFee).toBe(20_000);

      const after = findTenantBySlug('demo-shaurma');
      expect(after?.branding.primaryColor).toBe('#112233');
    } finally {
      // Возвращаем исходное состояние мок-данных.
      const tenant = findTenantBySlug('demo-shaurma');
      if (tenant && snapshot) Object.assign(tenant, snapshot);
    }
  });

  it('несуществующий slug — MockNotFoundError', async () => {
    await expect(
      tenantRepository.updateSettings('no-such-tenant', settingsPatchFromForm(emptySettingsForm())),
    ).rejects.toThrow(/not found/iu);
  });
});