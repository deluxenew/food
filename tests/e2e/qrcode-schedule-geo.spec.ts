import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * Топ-5 web-слой в mock-режиме (офлайн):
 * 1) QR-стол: /client/menu?tenant=&table=<token> → баннер «Стол 7»;
 * 2) предзаказ ко времени: слоты в checkout, выбор → «ко времени»;
 * 3) гео-подсказка адреса: debounce → выбор ставит подпись (mock-справочник).
 */

/** Корзина: 1 товар (клик до гидрации может быть проигнорирован — повтор). */
async function addToCart(page: import('@playwright/test').Page): Promise<void> {
  await gotoReady(page, '/client/menu');
  await expect(async () => {
    await page.getByTestId('add-to-cart').first().click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
  }).toPass({ timeout: 30_000 });
}

test('QR-стол: баннер на /client/menu?table=<token>', async ({ page }) => {
  await gotoReady(page, '/client/menu?tenant=demo-shaurma&table=qr-token-1');
  await expect(page.getByTestId('table-banner')).toContainText('Стол 7');
});

test('предзаказ: слот времени в checkout, выбор фиксируется', async ({ page }) => {
  await addToCart(page);

  await gotoReady(page, '/client/cart');
  await expect(page.getByTestId('schedule-selector')).toBeVisible();

  await page.getByTestId('schedule-1h').click();
  await expect(page.getByTestId('schedule-1h')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('checkout-form')).toContainText('ко времени');

  await submitWithRetry(
    page,
    'checkout-submit',
    (timeoutMs) => page.waitForURL(/\/client\/orders\//, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('checkout-name').fill('Иван');
        await page.getByTestId('checkout-phone').fill('+7 999 123-45-67');
      },
    },
  );
  await expect(page.getByTestId('order-detail')).toBeVisible();
});

test('геоподсказка: подсказки адреса и выбор подписи (доставка)', async ({ page }) => {
  await addToCart(page);

  await gotoReady(page, '/client/cart');
  await page.getByTestId('channel-delivery').click();

  // Ручной ввод → debounce 350 мс + mock-латентность → список подсказок.
  // Повтор: fill до гидрации теряет input-событие (паритет submitWithRetry).
  await expect(async () => {
    await page.getByTestId('checkout-address').fill('Тверская');
    await expect(page.getByTestId('address-suggestions')).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 30_000 });

  // Выбор подсказки ставит полную подпись адреса в поле.
  await page.getByTestId('address-suggestion').first().click();
  await expect(page.getByTestId('checkout-address')).toHaveValue(/Тверская улица/);
  await expect(page.getByTestId('address-suggestions')).toHaveCount(0);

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
});