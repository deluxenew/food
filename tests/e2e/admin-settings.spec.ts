import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * P3-3: админ-настройки тенанта (брендинг/часы/зоны) — сохранение
 * в mock-режиме и валидация формы. Вход: owner@example.local (tenant_owner).
 */
async function loginAsOwner(page: import('@playwright/test').Page): Promise<void> {
  await gotoReady(page, '/admin/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/admin\/?$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('owner@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );
}

test('админ открывает настройки и сохраняет без изменений', async ({ page }) => {
  await loginAsOwner(page);
  await gotoReady(page, '/admin/settings/general');
  await expect(page.getByTestId('settings-branding')).toBeVisible();
  await expect(page.getByTestId('settings-hours')).toBeVisible();
  await expect(page.getByTestId('settings-zones')).toBeVisible();

  await submitWithRetry(
    page,
    'settings-save',
    (timeoutMs) => page.getByTestId('settings-success').waitFor({ state: 'visible', timeout: timeoutMs }),
  );
});

test('невалидный цвет блокирует сохранение с ошибкой', async ({ page }) => {
  await loginAsOwner(page);
  await gotoReady(page, '/admin/settings/general');
  await expect(page.getByTestId('settings-save')).toBeVisible();

  await submitWithRetry(
    page,
    'settings-save',
    (timeoutMs) => page.getByTestId('settings-error').waitFor({ state: 'visible', timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('settings-primary').fill('не-цвет');
      },
    },
  );
  await expect(page.getByTestId('settings-success')).toHaveCount(0);
});