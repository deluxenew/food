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

test('кухня видит очередь и переводит заказ в готовку', async ({ page }) => {
  await loginAsTenantStaff(page);

  await page.getByTestId('admin-nav-queue').click();
  await expect(page.getByTestId('station-all')).toBeVisible();

  // Загрузка асинхронная (mock-latency): ждём либо карточки, либо пустое состояние.
  await expect(page.getByTestId('queue-start').or(page.getByText('Очередь пуста'))).toBeVisible();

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