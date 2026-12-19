import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * R1.1d: живая геопозиция курьера в UI (mock-режим).
 * Клиент видит точку на схематичной карте заказа в пути; курьер публикует
 * координаты из кабинета (geolocation подменён через контекст Playwright).
 */
test.use({
  permissions: ['geolocation'],
  geolocation: { latitude: 55.76, longitude: 37.62 },
});

test('клиент видит точку курьера на странице заказа в пути', async ({ page }) => {
  await gotoReady(page, '/client/orders/ord-4');
  await expect(page.getByTestId('order-detail')).toBeVisible();
  await expect(page.getByTestId('delivery-map')).toBeVisible();
  await expect(page.getByTestId('courier-location-map')).toBeVisible();
  await expect(page.getByTestId('courier-location-marker')).toBeVisible();
  await expect(page.getByTestId('courier-location-coords')).toContainText('55.75100');
});

test('курьер публикует геопозицию из кабинета', async ({ page }) => {
  await gotoReady(page, '/courier/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/courier$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('courier@demo.local');
        await page.getByTestId('login-password').fill('password123');
      },
    },
  );

  await gotoReady(page, '/courier/delivery/mct-1');
  await expect(page.getByTestId('courier-detail')).toBeVisible();

  // Гонка гидрации: повторяем клик до появления подтверждения отправки.
  const deadline = Date.now() + 25_000;
  for (;;) {
    await page.getByTestId('courier-location-toggle').click();
    if (await page.getByTestId('courier-location-sent').isVisible().catch(() => false)) break;
    if (Date.now() >= deadline) throw new Error('геопозиция не отправлена за 25s');
  }
  await expect(page.getByTestId('courier-location-sent')).toContainText('55.76000');
});
