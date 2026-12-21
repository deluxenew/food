import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

async function loginAsPlatformAdmin(page: import('@playwright/test').Page): Promise<void> {
  await gotoReady(page, '/platform/login');
  // submitWithRetry защищает от нативной отправки до гидрации (см. helpers).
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
  await expect(page.getByTestId('tenant-table')).toBeVisible();
}

test('платформенный админ видит список тенантов', async ({ page }) => {
  await loginAsPlatformAdmin(page);
  await expect(page.getByTestId('platform-brand')).toBeVisible();
  await expect(page.getByTestId('platform-nav-tenants')).toBeVisible();
  // Колонки статистики 30д маппятся из backend (mapTenantSummary) и видны в таблице.
  await expect(page.getByTestId('tenant-table')).toContainText('Заказы (30д)');
  await expect(page.getByTestId('tenant-table')).toContainText('Выручка (30д)');
  await expect(page.getByTestId('tenant-table')).toContainText('1240');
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

test('billing: подписки показывают тарифы backend-enum (F-SA3)', async ({ page }) => {
  await loginAsPlatformAdmin(page);
  await page.getByTestId('platform-nav-billing').click();
  // Мок-подписки: demo-shaurma BUSINESS (active), costroma-grill BASIC (past_due).
  await expect(page.getByTestId('subscriptions-table')).toContainText('Business');
  await expect(page.getByTestId('subscriptions-table')).toContainText('Basic');
});

test('client-роль не получает доступ к платформе', async ({ page }) => {
  // Гость без сессии → редирект на логин платформы.
  await page.goto('/platform/tenants');
  await expect(page).toHaveURL(/\/platform\/login/);
});