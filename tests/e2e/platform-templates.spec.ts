import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * F-SA8: /platform/templates в mock-режиме (B-SA4′-паритет) — сид-список
 * (9 шаблонов, сортировка по slug), создание/правка с клиент-валидацией,
 * деактивация/активация, удаление через ConfirmDelete и аудит template.*.
 */

async function openTemplatesPage(page: Page): Promise<void> {
  await gotoReady(page, '/platform/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/platform\/tenants$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('admin@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );
  await expect(page.getByTestId('platform-nav-templates')).toBeVisible();
  await gotoReady(page, '/platform/templates');
  await expect(page.getByTestId('platform-templates-table')).toBeVisible();
  // SSR отдаёт пустую таблицу (стор: loading=false), поэтому toBeVisible проходит
  // до гидрации, а клик по кнопке до прикрепления обработчиков теряется (гонка
  // Suspense — см. helpers.submitWithRetry). Данные в таблице появляются только
  // после клиентского load() — детерминированный маркер готовности страницы.
  await expect(page.getByTestId('platform-templates-table')).toContainText('order_created');
}

test('сид-список: шаблоны и каналы из seed', async ({ page }) => {
  await openTemplatesPage(page);

  const table = page.getByTestId('platform-templates-table');
  await expect(table).toContainText('order_created');
  await expect(table).toContainText('order_ready');
  await expect(table).toContainText('payment_paid');
  await expect(table).toContainText('queue_position_changed');
  // SMS — легаси-канал у шаблона order_cancelled.
  await expect(table).toContainText('PUSH, EMAIL, SMS');
});

test('создание: новый шаблон появляется в списке', async ({ page }) => {
  await openTemplatesPage(page);

  await page.getByTestId('platform-template-create').click();
  await expect(page.getByTestId('platform-template-form')).toBeVisible();
  await page.getByTestId('platform-template-slug').fill('promo_launch');
  await page.getByTestId('platform-template-title').fill('Промо-запуск');
  await page.getByTestId('platform-template-body').fill('Новый ресторан открыт — приходите!');
  await page.getByTestId('platform-template-channel-EMAIL').check();
  await page.getByTestId('platform-template-submit').click();

  await expect(page.getByTestId('platform-templates-table')).toContainText('promo_launch');
});

test('невалидный slug → клиент-валидация, запрос не уходит', async ({ page }) => {
  await openTemplatesPage(page);

  await page.getByTestId('platform-template-create').click();
  await page.getByTestId('platform-template-slug').fill('Bad Slug');
  await page.getByTestId('platform-template-title').fill('Тест');
  await page.getByTestId('platform-template-body').fill('Тело');
  await page.getByTestId('platform-template-submit').click();

  await expect(page.getByTestId('platform-template-form')).toContainText('латиница строчная');
  // Форма остаётся открытой, шаблон не создан.
  await expect(page.getByTestId('platform-template-form')).toBeVisible();
  await expect(page.getByTestId('platform-templates-table')).not.toContainText('Bad Slug');
});

test('занятый slug → клиент-валидация (паритет 409)', async ({ page }) => {
  await openTemplatesPage(page);

  await page.getByTestId('platform-template-create').click();
  await page.getByTestId('platform-template-slug').fill('order_created');
  await page.getByTestId('platform-template-title').fill('Дубликат');
  await page.getByTestId('platform-template-body').fill('Тело дубликата');
  await page.getByTestId('platform-template-submit').click();

  await expect(page.getByTestId('platform-template-form')).toContainText('уже существует');
});

test('правка: изменение заголовка обновляет строку', async ({ page }) => {
  await openTemplatesPage(page);

  await page.getByTestId('platform-template-edit-tpl-order-ready').click();
  await expect(page.getByTestId('platform-template-form')).toBeVisible();
  await page.getByTestId('platform-template-title').fill('Заказ готов к выдаче');
  await page.getByTestId('platform-template-submit').click();

  await expect(page.getByTestId('platform-templates-table')).toContainText('Заказ готов к выдаче');
});

test('деактивация/активация: статус и кнопка меняются', async ({ page }) => {
  await openTemplatesPage(page);

  await page.getByTestId('platform-template-toggle-tpl-order-ready').click();

  await expect(page.getByTestId('platform-template-toggle-tpl-order-ready')).toContainText('Активировать');
  await expect(page.getByTestId('platform-templates-table')).toContainText('Отключён');

  await page.getByTestId('platform-template-toggle-tpl-order-ready').click();
  await expect(page.getByTestId('platform-template-toggle-tpl-order-ready')).toContainText('Деактивировать');
});

test('удаление через ConfirmDelete', async ({ page }) => {
  await openTemplatesPage(page);

  await page.getByTestId('platform-template-delete-tpl-order-cancelled').click();
  await expect(page.getByTestId('confirm-delete')).toBeVisible();
  await page.getByTestId('confirm-delete').click();

  await expect(page.getByTestId('platform-templates-table')).not.toContainText('order_cancelled');
});

test('после мутации аудит содержит template.created', async ({ page }) => {
  await openTemplatesPage(page);

  await page.getByTestId('platform-template-create').click();
  await expect(page.getByTestId('platform-template-form')).toBeVisible();
  await page.getByTestId('platform-template-slug').fill('audit_probe');
  await page.getByTestId('platform-template-title').fill('Аудит-проба');
  await page.getByTestId('platform-template-body').fill('Тело пробы');
  await page.getByTestId('platform-template-submit').click();
  await expect(page.getByTestId('platform-templates-table')).toContainText('audit_probe');

  // SPA-навигация по сайдбару: mock-состояние сохраняется.
  await page.getByTestId('platform-nav-audit').click();
  await expect(page.getByTestId('audit-log-table')).toContainText('template.created');
});