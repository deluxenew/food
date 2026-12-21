import { describe, expect, it } from 'vitest';
import { platformRepository } from '../../../app/services/mock/repositories/platformRepository';
import { MockApiError, MockNotFoundError } from '../../../app/services/mock/mockMode';

/**
 * F-SA6: mock-паритет B-SA3 — GET /platform/settings (сид миграции 006, сортировка
 * по key), PATCH-upsert с валидацией реестра (unknown key 422, валюта ISO-4217,
 * полный map цен, flags boolean), DELETE + аудит setting.created/updated/deleted.
 */

async function expectMockError(promise: Promise<unknown>, status: number, messagePart?: string): Promise<MockApiError> {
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

const SEED_PLANS = { FREE: 0, BASIC: 99_000, BUSINESS: 249_000, PREMIUM: 499_000 };

describe('mock platformRepository.listSettings/getSetting (F-SA6)', () => {
  it('возвращает сид-ключи, сортировка по key', async () => {
    const rows = await platformRepository.listSettings();

    expect(rows.map((row) => row.key)).toEqual(['billing.currency', 'billing.plans', 'feature_flags']);
    expect(rows.find((row) => row.key === 'billing.currency')?.value).toBe('RUB');
    expect(rows.find((row) => row.key === 'billing.plans')?.value).toEqual(SEED_PLANS);
    expect(rows.find((row) => row.key === 'feature_flags')?.value).toEqual({});
  });

  it('getSetting отдаёт строку; неизвестный ключ → MockNotFoundError', async () => {
    const row = await platformRepository.getSetting('billing.currency');
    expect(row.value).toBe('RUB');

    await expect(platformRepository.getSetting('no-such-key')).rejects.toThrow(MockNotFoundError);
  });
});

describe('mock platformRepository.setSetting — реестр значений (F-SA6)', () => {
  it('unknown key → 422 «Неизвестный ключ настройки»', async () => {
    await expectMockError(platformRepository.setSetting('unknown.flag', true), 422, 'Неизвестный ключ');
  });

  it('billing.currency: ISO-4217; валидное значение + аудит setting.updated', async () => {
    await expectMockError(platformRepository.setSetting('billing.currency', 'rub'), 422, 'три заглавные буквы');
    await expectMockError(platformRepository.setSetting('billing.currency', 'RUB1'), 422, 'три заглавные буквы');

    const updated = await platformRepository.setSetting('billing.currency', 'USD');
    expect(updated.value).toBe('USD');

    const logs = await platformRepository.listAuditLogs();
    const entry = logs.find((log) => log.action === 'setting.updated' && log.targetId === 'billing.currency');
    expect(entry?.meta).toMatchObject({ before: 'RUB', after: 'USD' });
    expect(entry?.targetType).toBe('setting');

    // Восстановление сида для последующих тестов.
    await platformRepository.setSetting('billing.currency', 'RUB');
  });

  it('billing.plans: полный map четырёх тарифов, строгие значения', async () => {
    await expectMockError(platformRepository.setSetting('billing.plans', { FREE: 0 }), 422, 'полный map');
    await expectMockError(platformRepository.setSetting('billing.plans', { ...SEED_PLANS, ENTERPRISE: 1 }), 422, 'полный map');
    await expectMockError(platformRepository.setSetting('billing.plans', { ...SEED_PLANS, BUSINESS: -1 }), 422, 'целые копейки');
    await expectMockError(platformRepository.setSetting('billing.plans', { ...SEED_PLANS, FREE: 1.5 }), 422, 'целые копейки');

    const updated = await platformRepository.setSetting('billing.plans', { ...SEED_PLANS, BUSINESS: 250_000 });
    expect(updated.value).toEqual({ ...SEED_PLANS, BUSINESS: 250_000 });

    // Восстановление сида.
    await platformRepository.setSetting('billing.plans', SEED_PLANS);
  });

  it('feature_flags: только record<string, boolean>', async () => {
    await expectMockError(platformRepository.setSetting('feature_flags', { flag: 'yes' }), 422, 'true/false');
    await expectMockError(platformRepository.setSetting('feature_flags', { flag: 1 }), 422, 'true/false');
    await expectMockError(platformRepository.setSetting('feature_flags', 'nope'), 422, 'объект');

    const updated = await platformRepository.setSetting('feature_flags', { new_flag: true });
    expect(updated.value).toEqual({ new_flag: true });

    // Восстановление сида.
    await platformRepository.setSetting('feature_flags', {});
  });
});

describe('mock platformRepository.deleteSetting + upsert-восстановление (F-SA6)', () => {
  it('неизвестный ключ → MockNotFoundError', async () => {
    await expect(platformRepository.deleteSetting('no-such-key')).rejects.toThrow(MockNotFoundError);
  });

  it('удаление → строка исчезает, аудит setting.deleted; PATCH восстанавливает (setting.created)', async () => {
    const deleted = await platformRepository.deleteSetting('billing.currency');
    expect(deleted).toEqual({ key: 'billing.currency', deleted: true });
    expect((await platformRepository.listSettings()).map((row) => row.key)).not.toContain('billing.currency');

    const logs = await platformRepository.listAuditLogs();
    const entry = logs.find((log) => log.action === 'setting.deleted' && log.targetId === 'billing.currency');
    expect(entry?.meta).toMatchObject({ before: 'RUB' });

    // Upsert-создание восстановленной настройки — аудит setting.created.
    const recreated = await platformRepository.setSetting('billing.currency', 'RUB');
    expect(recreated.value).toBe('RUB');
    const logsAfter = await platformRepository.listAuditLogs();
    expect(logsAfter.some((log) => log.action === 'setting.created' && log.targetId === 'billing.currency')).toBe(true);
  });
});