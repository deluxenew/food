import { expect, test } from '@playwright/test';
import { gotoReady } from './helpers';

/**
 * P1-9: рекламный слот витрины. Кампании слотов не затирают друг друга,
 * клик по креативу трекается и не ломает UI.
 */

test('витрина рендерит рекламный слот promo_teaser без краша', async ({ page }) => {
  await gotoReady(page, '/');

  await expect(page.getByTestId('ad-slot')).toBeVisible();
  await expect(page.getByTestId('ad-tracker').first()).toBeVisible();
  await expect(page.getByTestId('my-home-3d-teaser')).toBeVisible();
});

test('клик по 3D-превью открывает модалку (трекинг click не ломает UI)', async ({ page }) => {
  await gotoReady(page, '/');

  await page.getByTestId('my-home-3d-open').click();
  await expect(page.getByRole('dialog')).toBeVisible();

  // Страница не перезагрузилась и не навигировала — URL остался корневым.
  await expect(page).toHaveURL(/\/$/);
});
