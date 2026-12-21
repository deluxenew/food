import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * F3: отказ геолокации — UI показывает ошибку, а не бесконечное
 * «Ожидание координат…». Контекст Playwright без разрешения geolocation:
 * headless-браузер отклоняет запрос → error-колбэк watchPosition.
 */
test('отказ геолокации: ошибка видна, ожидание не висит', async ({ page }) => {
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

  // Гонка гидрации: повторяем клик, пока ошибка не появится.
  await expect(async () => {
    await page.getByTestId('courier-location-toggle').click();
    await expect(page.getByTestId('courier-location-error')).toBeVisible();
  }).toPass({ timeout: 30_000 });

  await expect(page.getByTestId('courier-location-error')).toContainText('Геолокация');
  await expect(page.getByTestId('courier-location-waiting')).toHaveCount(0);
  // F8: предупреждение, что трекинг остановится при уходе со страницы.
  await expect(page.getByTestId('courier-location-note')).toBeVisible();
});