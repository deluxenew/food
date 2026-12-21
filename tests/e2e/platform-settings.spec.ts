import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * F-SA6: /platform/settings в mock-режиме (B-SA3-паритет) — список key-value
 * настроек, типизированные редакторы (валюта/цены/флаги) с клиент-валидацией,
 * удаление через ConfirmDelete и аудит setting.*.
 */

async function loginAsPlatformAdmin(page: Page): Promise<void> {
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
  await expect(page.getByTestId('platform-nav-settings')).toBeVisible();
}

async function openSettingsPage(page: Page): Promise<void> {
  await loginAsPlatformAdmin(page);
  await gotoReady(page, '/platform/settings');
  await expect(page.getByTestId('platform-settings-list')).toBeVisible();
}

test('список настроек: сид-ключи и значения', async ({ page }) => {
  await openSettingsPage(page);

  const list = page.getByTestId('platform-settings-list');
  await expect(list).toContainText('billing.currency');
  await expect(list).toContainText('RUB');
  await expect(list).toContainText('billing.plans');
  await expect(list).toContainText('feature_flags');
});

test('редактор валюты: RUB → USD', async ({ page }) => {
  await openSettingsPage(page);

  await page.getByTestId('platform-setting-edit-billing.currency').click();
  await expect(page.getByTestId('platform-setting-editor')).toBeVisible();
  await page.getByTestId('platform-setting-currency').fill('USD');
  await page.getByTestId('platform-setting-submit').click();

  await expect(page.getByTestId('platform-setting-row-billing.currency')).toContainText('USD');
});

test('невалидная валюта → клиент-валидация, запрос не уходит', async ({ page }) => {
  await openSettingsPage(page);

  await page.getByTestId('platform-setting-edit-billing.currency').click();
  await page.getByTestId('platform-setting-currency').fill('rub');
  await page.getByTestId('platform-setting-submit').click();

  await expect(page.getByTestId('platform-setting-editor-error')).toContainText('три заглавные буквы');
  // Редактор остаётся открытым, значение строки не изменилось.
  await expect(page.getByTestId('platform-setting-editor')).toBeVisible();
  await expect(page.getByTestId('platform-setting-row-billing.currency')).toContainText('RUB');
});

test('редактор цен: префилл сид-значений и правка BUSINESS', async ({ page }) => {
  await openSettingsPage(page);

  await page.getByTestId('platform-setting-edit-billing.plans').click();
  await expect(page.getByTestId('platform-setting-plan-FREE')).toHaveValue('0');
  await expect(page.getByTestId('platform-setting-plan-BUSINESS')).toHaveValue('249000');

  await page.getByTestId('platform-setting-plan-BUSINESS').fill('250000');
  await page.getByTestId('platform-setting-submit').click();

  await expect(page.getByTestId('platform-setting-row-billing.plans')).toContainText('"BUSINESS":250000');
});

test('фича-флаги: добавление флага через JSON-редактор', async ({ page }) => {
  await openSettingsPage(page);

  await page.getByTestId('platform-setting-edit-feature_flags').click();
  await page.getByTestId('platform-setting-flags-json').fill('{"platform_settings": true}');
  await page.getByTestId('platform-setting-submit').click();

  await expect(page.getByTestId('platform-setting-row-feature_flags')).toContainText('"platform_settings":true');
});

test('невалидный флаг → клиент-валидация JSON-редактора', async ({ page }) => {
  await openSettingsPage(page);

  await page.getByTestId('platform-setting-edit-feature_flags').click();
  await page.getByTestId('platform-setting-flags-json').fill('{"flag": "yes"}');
  await page.getByTestId('platform-setting-submit').click();

  await expect(page.getByTestId('platform-setting-editor-error')).toContainText('true/false');
});

test('удаление настройки через ConfirmDelete', async ({ page }) => {
  await openSettingsPage(page);

  await page.getByTestId('platform-setting-delete-billing.currency').click();
  await expect(page.getByTestId('confirm-delete')).toBeVisible();
  await page.getByTestId('confirm-delete').click();

  await expect(page.getByTestId('platform-setting-row-billing.currency')).toHaveCount(0);
});

test('после мутации аудит содержит setting.updated', async ({ page }) => {
  await openSettingsPage(page);

  await page.getByTestId('platform-setting-edit-billing.currency').click();
  await page.getByTestId('platform-setting-currency').fill('USD');
  await page.getByTestId('platform-setting-submit').click();
  await expect(page.getByTestId('platform-setting-row-billing.currency')).toContainText('USD');

  // SPA-навигация по сайдбару: mock-состояние сохраняется.
  await page.getByTestId('platform-nav-audit').click();
  await expect(page.getByTestId('audit-log-table')).toContainText('setting.updated');
});