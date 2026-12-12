import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

async function loginAsTenantStaff(page: import('@playwright/test').Page): Promise<void> {
  await gotoReady(page, '/admin/login');
  // submitWithRetry защищает от нативной отправки до гидрации (см. helpers).
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/admin$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('owner@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );
  await expect(page.getByTestId('current-tenant')).toBeVisible();
}

test('персонал входит и видит дашборд тенанта', async ({ page }) => {
  await loginAsTenantStaff(page);
  await expect(page.getByTestId('admin-brand')).toBeVisible();
  await expect(page.getByTestId('admin-nav-dashboard')).toBeVisible();
});

test('статус тенанта не виден гостю — гость редиректится на логин', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login/);
});

test('админ управляет stop-list товаров', async ({ page }) => {
  await loginAsTenantStaff(page);

  await page.getByTestId('admin-nav-menu-products').click();
  await expect(page.getByTestId('products-table')).toBeVisible();

  const toggle = page.getByTestId(/^stop-list-toggle-/).first();
  await expect(toggle).toBeVisible();
  await toggle.click();

  // Таблица перезагружается — товар остаётся на месте.
  await expect(page.getByTestId('products-table')).toBeVisible();
});

test('админ фильтрует заказы по статусу', async ({ page }) => {
  await loginAsTenantStaff(page);

  await page.getByTestId('admin-nav-orders').click();
  await expect(page.getByTestId('order-card').first()).toBeVisible();

  await page.getByTestId('order-filter-created').click();
  await expect(page.getByTestId('order-filter-created')).toHaveClass(/btn-primary/);
});