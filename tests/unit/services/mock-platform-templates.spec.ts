import { describe, expect, it } from 'vitest';
import { platformRepository } from '../../../app/services/mock/repositories/platformRepository';
import { MockApiError, MockNotFoundError } from '../../../app/services/mock/mockMode';

/**
 * F-SA8: mock-паритет B-SA4′ — GET /platform/notification-templates (сид seed.ts:
 * 9 slug, сортировка по slug), создание/правка с валидацией (slug-регия,
 * заголовок 1–200, тело 1–5000, каналы непустые без дублей → 422; занятый slug →
 * 409 с details.field), удаление и аудит template.created/updated/deleted.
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

/** Сортировка seed-слуго́в по localeCompare (порядок backend ORDER BY slug). */
const SEED_SLUGS = [
  'order_cancelled',
  'order_completed',
  'order_confirmed',
  'order_cooking',
  'order_created',
  'order_delivering',
  'order_ready',
  'payment_paid',
  'queue_position_changed',
];

describe('mock platformRepository.listTemplates (F-SA8)', () => {
  it('возвращает сид — 9 шаблонов, сортировка по slug', async () => {
    const rows = await platformRepository.listTemplates();

    expect(rows.map((row) => row.slug)).toEqual(SEED_SLUGS);
    expect(rows.every((row) => row.isActive)).toBe(true);
  });

  it('SMS — легаси-канал у шаблона order_cancelled', async () => {
    const rows = await platformRepository.listTemplates();

    expect(rows.find((row) => row.slug === 'order_cancelled')?.channels).toEqual(['PUSH', 'EMAIL', 'SMS']);
    expect(rows.find((row) => row.slug === 'order_created')?.channels).toEqual(['PUSH', 'EMAIL']);
  });
});

describe('mock platformRepository.createTemplate — валидация (F-SA8)', () => {
  it('невалидный slug → 422', async () => {
    await expectMockError(
      platformRepository.createTemplate({ slug: 'Bad Slug', titleTemplate: 'Т', bodyTemplate: 'B', channels: ['PUSH'] }),
      422,
      'латиница строчная',
    );
    await expectMockError(
      platformRepository.createTemplate({ slug: '_leading', titleTemplate: 'Т', bodyTemplate: 'B', channels: ['PUSH'] }),
      422,
      'латиница строчная',
    );
  });

  it('пустой заголовок/тело → 422 (границы 1–200 / 1–5000)', async () => {
    await expectMockError(
      platformRepository.createTemplate({ slug: 'ok_slug', titleTemplate: '', bodyTemplate: 'B', channels: ['PUSH'] }),
      422,
      'от 1 до 200',
    );
    await expectMockError(
      platformRepository.createTemplate({ slug: 'ok_slug', titleTemplate: 'Т', bodyTemplate: '', channels: ['PUSH'] }),
      422,
      'от 1 до 5000',
    );
  });

  it('каналы: пустой массив и дубли → 422', async () => {
    await expectMockError(
      platformRepository.createTemplate({ slug: 'ok_slug', titleTemplate: 'Т', bodyTemplate: 'B', channels: [] }),
      422,
      'хотя бы один',
    );
    await expectMockError(
      platformRepository.createTemplate({ slug: 'ok_slug', titleTemplate: 'Т', bodyTemplate: 'B', channels: ['PUSH', 'PUSH'] }),
      422,
      'повторяться',
    );
  });

  it('занятый slug → 409 с details.field=slug (паритет backend pre-check)', async () => {
    const error = await expectMockError(
      platformRepository.createTemplate({ slug: 'order_created', titleTemplate: 'Т', bodyTemplate: 'B', channels: ['PUSH'] }),
      409,
      'уже существует',
    );
    expect(error.details).toEqual({ field: 'slug' });
  });
});

describe('mock platformRepository.createTemplate — успех (F-SA8)', () => {
  it('создаёт шаблон: isActive по умолчанию true, аудит template.created', async () => {
    const created = await platformRepository.createTemplate({
      slug: 'promo_test',
      titleTemplate: 'Промо',
      bodyTemplate: 'Скидка дня',
      channels: ['PUSH', 'EMAIL'],
    });

    expect(created.isActive).toBe(true);
    expect(created.slug).toBe('promo_test');
    expect(created.channels).toEqual(['PUSH', 'EMAIL']);

    const logs = await platformRepository.listAuditLogs();
    const entry = logs.find((log) => log.action === 'template.created' && log.targetId === created.id);
    expect(entry?.targetType).toBe('template');
    expect(entry?.tenantSlug).toBeNull();
    expect(entry?.meta).toMatchObject({ after: { slug: 'promo_test', isActive: true } });

    // Восстановление сида для последующих тестов.
    await platformRepository.deleteTemplate(created.id);
  });

  it('isActive задан явно → сохраняется как передан', async () => {
    const created = await platformRepository.createTemplate({
      slug: 'promo_disabled',
      titleTemplate: 'Черновик',
      bodyTemplate: 'Тело',
      channels: ['PUSH'],
      isActive: false,
    });
    expect(created.isActive).toBe(false);

    await platformRepository.deleteTemplate(created.id);
  });
});

describe('mock platformRepository.updateTemplate (F-SA8)', () => {
  it('частичная правка: заголовок + аудит before/after; updatedAt меняется', async () => {
    const updated = await platformRepository.updateTemplate('tpl-order-created', { titleTemplate: 'Новый заголовок' });

    expect(updated.titleTemplate).toBe('Новый заголовок');
    // Сид-дата фиксирована — новая strictly позже (триггера нет, updatedAt проставляется явно).
    expect(updated.updatedAt).not.toBe('2026-12-01T00:00:00.000Z');

    const logs = await platformRepository.listAuditLogs();
    const entry = logs.find((log) => log.action === 'template.updated' && log.targetId === 'tpl-order-created');
    expect(entry?.targetType).toBe('template');
    expect(entry?.tenantSlug).toBeNull();
    expect(entry?.meta).toMatchObject({
      before: { titleTemplate: 'Заказ №{{orderNumber}} принят' },
      after: { titleTemplate: 'Новый заголовок' },
    });

    // Восстановление заголовка сида.
    await platformRepository.updateTemplate('tpl-order-created', { titleTemplate: 'Заказ №{{orderNumber}} принят' });
  });

  it('деактивация: isActive=false патчится на месте', async () => {
    const updated = await platformRepository.updateTemplate('tpl-order-ready', { isActive: false });

    expect(updated.isActive).toBe(false);
    expect((await platformRepository.listTemplates()).find((row) => row.slug === 'order_ready')?.isActive).toBe(false);

    // Восстановление сида.
    await platformRepository.updateTemplate('tpl-order-ready', { isActive: true });
  });

  it('неизвестный id → MockNotFoundError', async () => {
    await expect(platformRepository.updateTemplate('no-such-id', { isActive: false })).rejects.toThrow(MockNotFoundError);
  });

  it('невалидные поля → 422', async () => {
    await expectMockError(platformRepository.updateTemplate('tpl-order-created', { titleTemplate: '' }), 422, 'от 1 до 200');
    await expectMockError(platformRepository.updateTemplate('tpl-order-created', { slug: 'Bad Slug' }), 422, 'латиница строчная');
    await expectMockError(
      platformRepository.updateTemplate('tpl-order-created', { channels: ['SMS', 'SMS'] }),
      422,
      'повторяться',
    );
  });

  it('slug, занятый другим шаблоном → 409 details.field=slug', async () => {
    const error = await expectMockError(
      platformRepository.updateTemplate('tpl-order-created', { slug: 'order_confirmed' }),
      409,
      'уже существует',
    );
    expect(error.details).toEqual({ field: 'slug' });
  });
});

describe('mock platformRepository.deleteTemplate (F-SA8)', () => {
  it('неизвестный id → MockNotFoundError', async () => {
    await expect(platformRepository.deleteTemplate('no-such-id')).rejects.toThrow(MockNotFoundError);
  });

  it('удаляет строку + аудит template.deleted (before)', async () => {
    const deleted = await platformRepository.deleteTemplate('tpl-queue-position-changed');
    expect(deleted).toEqual({ id: 'tpl-queue-position-changed', deleted: true });
    expect((await platformRepository.listTemplates()).map((row) => row.slug)).not.toContain('queue_position_changed');

    const logs = await platformRepository.listAuditLogs();
    const entry = logs.find((log) => log.action === 'template.deleted' && log.targetId === 'tpl-queue-position-changed');
    expect(entry?.targetType).toBe('template');
    expect(entry?.meta).toMatchObject({ before: { slug: 'queue_position_changed' } });
  });
});