import { expect, test } from '@playwright/test';
import { gotoReady } from './helpers';

/**
 * P3-2: лендинг My Home 3D (targetUrl кампании camp-3) и валидность
 * targetUrl баннеров: раньше вели на несуществующие роуты (404).
 */
test('лендинг My Home 3D открывается и рендерит сцену', async ({ page }) => {
  await gotoReady(page, '/promo/my-home-3d?tenant=demo-shaurma');
  await expect(page.getByTestId('promo-my-home-3d')).toBeVisible();
  await expect(page.getByTestId('my-home-3d-scene')).toBeVisible();
  await expect(page.getByTestId('promo-menu-link')).toHaveAttribute('href', '/client/menu');
});

test('targetUrl баннера ведёт на существующий роут товара', async ({ page }) => {
  // Прямой переход по исправленному targetUrl кампании camp-1.
  await gotoReady(page, '/client/menu/combo-sitny?tenant=demo-shaurma');
  await expect(page.locator('body')).toContainText('Комбо «Сытное»');
  await expect(page.getByTestId('add-to-cart-detail')).toBeVisible();
});

test('тизер на главной открывает 3D-превью (модалка)', async ({ page }) => {
  await gotoReady(page, '/?tenant=demo-shaurma');
  await expect(page.getByTestId('my-home-3d-teaser')).toBeVisible();
  await page.getByTestId('my-home-3d-open').click();
  await expect(page.getByTestId('my-home-3d-scene')).toBeVisible();
});