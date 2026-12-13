import { expect, test } from '@playwright/test';
import { gotoReady } from './helpers';

/**
 * P1-6: «Попробовать снова» на странице ошибки ведёт на главную,
 * а не оставляет пользователя на несуществующем URL.
 */
test('ошибка → «Попробовать снова» → главная', async ({ page }) => {
  await gotoReady(page, '/client/definitely-not-a-page-xyz');

  // Страница ошибки отрендерена.
  await expect(page.getByRole('button', { name: 'Попробовать снова' })).toBeVisible();

  await page.getByRole('button', { name: 'Попробовать снова' }).click();

  // Редирект на главную.
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe('/');
});