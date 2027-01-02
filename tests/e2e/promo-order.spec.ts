import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * T07: новые поля OrderResponse видны на странице заказа (mock-режим, офлайн):
 * 1) промокод — заказ с SHAWARMA10 показывает промокод и скидку;
 * 2) предзаказ — слот +1 час показывает «Предзаказ» с датой;
 * 3) QR-стол — заказ через меню с ?table=<token> показывает label стола.
 */

/** Корзина: 1 товар (клик до гидрации может быть проигнорирован — повтор). */
async function addToCart(page: import('@playwright/test').Page): Promise<void> {
  await gotoReady(page, '/client/menu');
  await expect(async () => {
    await page.getByTestId('add-to-cart').first().click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
  }).toPass({ timeout: 30_000 });
}

test('заказ с промокодом: промокод и скидка видны в детали заказа', async ({ page }) => {
  await addToCart(page);

  await gotoReady(page, '/client/cart');
  await expect(page.getByTestId('checkout-promo')).toBeVisible();

  await submitWithRetry(
    page,
    'checkout-submit',
    (timeoutMs) => page.waitForURL(/\/client\/orders\//, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('checkout-name').fill('Иван');
        await page.getByTestId('checkout-phone').fill('+7 999 123-45-67');
        await page.getByTestId('checkout-promo').fill('SHAWARMA10');
      },
    },
  );

  await expect(page.getByTestId('order-detail')).toBeVisible();
  await expect(page.getByTestId('order-promo-code')).toContainText('SHAWARMA10');
  // Скидка 10% (mock PROMO_RATES) — строка «Скидка» в сумме заказа.
  await expect(page.getByTestId('order-detail')).toContainText('Скидка');
  // Предзаказа нет — поле не рендерится.
  await expect(page.getByTestId('order-scheduled-at')).toHaveCount(0);
});

test('предзаказ: выбранное время видно в детали заказа', async ({ page }) => {
  await addToCart(page);

  await gotoReady(page, '/client/cart');
  await page.getByTestId('schedule-1h').click();

  await submitWithRetry(
    page,
    'checkout-submit',
    (timeoutMs) => page.waitForURL(/\/client\/orders\//, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('checkout-name').fill('Мария');
        await page.getByTestId('checkout-phone').fill('+7 999 765-43-21');
      },
    },
  );

  await expect(page.getByTestId('order-detail')).toBeVisible();
  await expect(page.getByTestId('order-scheduled-at')).toContainText('Предзаказ');
  // Промокода не было — поле не рендерится.
  await expect(page.getByTestId('order-promo-code')).toHaveCount(0);
});

test('QR-стол: label стола виден в детали заказа', async ({ page }) => {
  // Вход по QR-ссылке: токен резолвится на странице меню (mock: «Стол 7»).
  await gotoReady(page, '/client/menu?tenant=demo-shaurma&table=qr-token-1');
  await expect(page.getByTestId('table-banner')).toContainText('Стол 7');

  await expect(async () => {
    await page.getByTestId('add-to-cart').first().click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
  }).toPass({ timeout: 30_000 });

  // Клиентская навигация — QR-контекст переживает её (pinia-store).
  await page.getByTestId('cart-link').click();
  await expect(page.getByTestId('checkout-table-note')).toContainText('Стол 7');

  await submitWithRetry(
    page,
    'checkout-submit',
    (timeoutMs) => page.waitForURL(/\/client\/orders\//, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('checkout-name').fill('Олег');
        await page.getByTestId('checkout-phone').fill('+7 999 555-66-77');
      },
    },
  );

  await expect(page.getByTestId('order-detail')).toBeVisible();
  await expect(page.getByTestId('order-table-label')).toContainText('Стол 7');
});