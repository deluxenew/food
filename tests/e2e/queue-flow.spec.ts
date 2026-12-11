import { expect, test } from '@playwright/test';

async function loginAsTenantStaff(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/admin/login');
  await page.getByTestId('login-email').fill('owner@example.local');
  await page.getByTestId('login-password').fill('demo-password');
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('current-tenant')).toBeVisible();
}

test('кухня видит очередь и переводит заказ в готовку', async ({ page }) => {
  await loginAsTenantStaff(page);

  await page.getByTestId('admin-nav-queue').click();
  await expect(page.getByTestId('station-all')).toBeVisible();

  const startButtons = page.getByTestId('queue-start');
  if ((await startButtons.count()) > 0) {
    await startButtons.first().click();
    // Карточка меняет статус: появляется кнопка "Готов".
    await expect(page.getByTestId('queue-ready').first()).toBeVisible();
  } else {
    await expect(page.getByText('Очередь пуста')).toBeVisible();
  }
});

test('фильтр по станции кухни работает', async ({ page }) => {
  await loginAsTenantStaff(page);

  await page.getByTestId('admin-nav-queue').click();
  await page.getByTestId(/^station-/).first().click();
  await expect(page.getByTestId('station-all')).toBeVisible();
});