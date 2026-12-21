import { describe, expect, it } from 'vitest';
import { adRepository } from '../../../app/services/mock/repositories/adRepository';
import { platformRepository } from '../../../app/services/mock/repositories/platformRepository';
import { auditLogs } from '../../../app/services/mock/data/audit';
import { campaigns } from '../../../app/services/mock/data/ads';
import { MockApiError, MockNotFoundError } from '../../../app/services/mock/mockMode';
import type { CampaignPlacement, CampaignType } from '../../../app/types/domains/ads';

/**
 * F-SA7: mock-паритет B-SA4 — POST /platform/ads (клиент-валидация enum'ов,
 * платформенная кампания с синтезированным креативом, БЕЗ аудита — backend
 * создание не логирует), PUT {isActive} (пауза/возобновление), DELETE
 * (+ аудит campaign.deleted, общий журнал data/audit.ts), GET /platform/ads/stats
 * (агрегат по всем кампаниям, ctr 2 знака).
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

describe('mock adRepository.createCampaign (F-SA7)', () => {
  it('пустое/пробельное название → 422; длиннее 200 → 422', async () => {
    await expectMockError(adRepository.createCampaign({ name: '  ', type: 'BANNER', placement: 'CART' }), 422, 'Название');
    await expectMockError(
      adRepository.createCampaign({ name: 'ы'.repeat(201), type: 'BANNER', placement: 'CART' }),
      422,
      'Название',
    );
  });

  it('неизвестные type/placement → 422', async () => {
    await expectMockError(
      adRepository.createCampaign({ name: 'Кампания', type: 'SMS' as unknown as CampaignType, placement: 'CART' }),
      422,
      'Тип',
    );
    await expectMockError(
      adRepository.createCampaign({ name: 'Кампания', type: 'BANNER', placement: 'SIDE_BAR' as unknown as CampaignPlacement }),
      422,
      'Плейсмент',
    );
  });

  it('создание: платформенная кампания, слот из плейсмента, креатив синтезирован', async () => {
    const created = await adRepository.createCampaign({
      name: ' Промо недели ',
      type: 'POPUP',
      placement: 'PROMO_PAGE',
    });

    expect(created.scope).toBe('platform');
    expect(created.tenantSlug).toBeNull();
    expect(created.slot).toBe('promo_teaser');
    expect(created.status).toBe('active');
    expect(created.creative.title).toBe('Промо недели');
    expect(created.creative.type).toBe('popup');
    expect(created.impressions).toBe(0);
    expect(created.clicks).toBe(0);
    expect(campaigns).toContainEqual(created);
  });

  it('isActive:false → статус paused', async () => {
    const created = await adRepository.createCampaign({
      name: 'Черновик',
      type: 'BANNER',
      placement: 'MENU_BOTTOM',
      isActive: false,
    });

    expect(created.status).toBe('paused');
    expect(created.slot).toBe('banner');
  });

  it('создание НЕ пишет аудит (паритет backend: create/update не логируются)', async () => {
    const before = auditLogs.length;
    await adRepository.createCampaign({ name: 'Без аудита', type: 'BANNER', placement: 'CART' });
    expect(auditLogs.length).toBe(before);
  });
});

describe('mock adRepository.setCampaignActive (F-SA7)', () => {
  it('пауза → paused, возобновление → active', async () => {
    const paused = await adRepository.setCampaignActive('camp-1', false);
    expect(paused.status).toBe('paused');

    const resumed = await adRepository.setCampaignActive('camp-1', true);
    expect(resumed.status).toBe('active');
  });

  it('неизвестный id → MockNotFoundError', async () => {
    await expect(adRepository.setCampaignActive('camp-nope', false)).rejects.toThrow(MockNotFoundError);
  });
});

describe('mock adRepository.deleteCampaign (F-SA7)', () => {
  it('удаляет кампанию и пишет аудит campaign.deleted', async () => {
    const before = auditLogs.length;
    const result = await adRepository.deleteCampaign('camp-5');

    expect(result).toEqual({ id: 'camp-5', deleted: true });
    expect(campaigns.some((campaign) => campaign.id === 'camp-5')).toBe(false);

    // Аудит: свежая запись первой; before — {id, name} (паритет backend-семантики).
    expect(auditLogs.length).toBe(before + 1);
    const entry = auditLogs[0]!;
    expect(entry.action).toBe('campaign.deleted');
    expect(entry.targetType).toBe('campaign');
    expect(entry.targetId).toBe('camp-5');
    expect(entry.actorEmail).toBe('admin@example.local');
    expect(entry.meta).toEqual({ before: { id: 'camp-5', name: 'Открытие: скидка 20%' } });
  });

  it('запись видна через platformRepository.listAuditLogs (общий журнал)', async () => {
    const logs = await platformRepository.listAuditLogs();

    expect(logs.some((log) => log.action === 'campaign.deleted' && log.targetId === 'camp-5')).toBe(true);
  });

  it('неизвестный id → MockNotFoundError, аудит не пишется', async () => {
    const before = auditLogs.length;
    await expect(adRepository.deleteCampaign('camp-nope')).rejects.toThrow(MockNotFoundError);
    expect(auditLogs.length).toBe(before);
  });
});

describe('mock adRepository.listCampaignStats (F-SA7)', () => {
  it('агрегат по всем кампаниям; ctr — округление до 2 знаков', async () => {
    // campaign без показов → ctr 0 (camp-5 удалён в тесте выше — состояние общее).
    const fresh = await adRepository.createCampaign({ name: 'Статистика', type: 'BANNER', placement: 'CART' });
    const rows = await adRepository.listCampaignStats();

    expect(rows).toHaveLength(campaigns.length);

    // camp-1: 87/1240*100 = 7.0161… → 7.02.
    expect(rows.find((row) => row.campaignId === 'camp-1')).toEqual({
      campaignId: 'camp-1',
      impressions: 1240,
      clicks: 87,
      ctr: 7.02,
    });
    // camp-4: 190/5200*100 = 3.6538… → 3.65.
    expect(rows.find((row) => row.campaignId === 'camp-4')?.ctr).toBe(3.65);
    // Нулевые показы → ctr = 0 (паритет buildCampaignStats).
    expect(rows.find((row) => row.campaignId === fresh.id)?.ctr).toBe(0);
  });
});