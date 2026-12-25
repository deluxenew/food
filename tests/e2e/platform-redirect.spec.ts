import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * P3-1: ролевой редирект + ролевые экраны входа (expectedRole).
 * - platform_admin через /admin/login попадает в platform-зону (не 403);
 * - персонал тенанта через /admin/login — в tenant-зону (/platform/login
 *   теперь экран только для SUPER_ADMIN);
 * - хаб «/» для platform_admin редиректит в /platform/tenants.
 */
test('platform_admin через /admin/login редиректит в платформу', async ({ page }) => {
  await gotoReady(page, '/admin/login');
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
  await expect(page.locator('body')).toContainText('Tenants');
});

test('персонал тенанта через /admin/login редиректит в админку', async ({ page }) => {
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
});

test('хаб «/» для platform_admin редиректит в /platform/tenants', async ({ page }) => {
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
  await gotoReady(page, '/');
  await page.waitForURL(/\/platform\/tenants/, { timeout: 10_000 });
});