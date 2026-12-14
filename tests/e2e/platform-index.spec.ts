import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * N6: прямой переход на /platform (раньше — 404, страницы-индекса не было).
 * Хаб редиректит по роли: platform_admin → /platform/tenants,
 * персонал тенанта → /admin, гость → /platform/login.
 */

test('platform_admin на /platform редиректит в /platform/tenants', async ({ page }) => {
  await gotoReady(page, '/platform/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/platform\/tenants/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('admin@platform.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );
  // Прямой переход на хаб зоны.
  await gotoReady(page, '/platform');
  await page.waitForURL(/\/platform\/tenants$/, { timeout: 10_000 });
});

test('персонал тенанта на /platform редиректит в /admin', async ({ page }) => {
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
  await gotoReady(page, '/platform');
  await page.waitForURL(/\/admin\/?$/, { timeout: 10_000 });
});

test('гость на /platform отправляется на логин платформы', async ({ page }) => {
  await gotoReady(page, '/platform');
  await expect(page).toHaveURL(/\/platform\/login/);
});