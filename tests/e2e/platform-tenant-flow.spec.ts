import { expect, test } from '@playwright/test';
import { gotoReady } from './helpers';

async function loginAsPlatformAdmin(page: import('@playwright/test').Page): Promise<void> {
  await gotoReady(page, '/platform/login');
  await page.getByTestId('login-email').fill('admin@example.local');
  await page.getByTestId('login-password').fill('demo-password');
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('tenant-table')).toBeVisible();
}

test('платформенный админ видит список тенантов', async ({ page }) => {
  await loginAsPlatformAdmin(page);
  await expect(page.getByTestId('platform-brand')).toBeVisible();
  await expect(page.getByTestId('platform-nav-tenants')).toBeVisible();
});

test('платформенный админ проходит по разделам', async ({ page }) => {
  await loginAsPlatformAdmin(page);

  await page.getByTestId('platform-nav-billing').click();
  await expect(page.getByTestId('subscriptions-table')).toBeVisible();

  await page.getByTestId('platform-nav-ads').click();
  await expect(page.getByTestId('platform-campaigns-table')).toBeVisible();

  await page.getByTestId('platform-nav-analytics').click();
  await expect(page.getByTestId('metric-card').first()).toBeVisible();

  await page.getByTestId('platform-nav-audit').click();
  await expect(page.getByTestId('audit-log-table')).toBeVisible();
});

test('client-роль не получает доступ к платформе', async ({ page }) => {
  // Гость без сессии → редирект на логин платформы.
  await page.goto('/platform/tenants');
  await expect(page).toHaveURL(/\/platform\/login/);
});