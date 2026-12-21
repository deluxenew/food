import { expect, test } from '@playwright/test';
import { gotoReady } from './helpers';

/**
 * F1: доставка ниже минимальной суммы — форма показывает ошибку и заказ
 * не создаётся (mock-режим; backend отвечает 422 details.minOrder, фронт
 * теперь маппит её в текст и дополнительно проверяет корзину до POST).
 */
test('доставка ниже минимума: ошибка в форме, заказ не создан', async ({ page }) => {
  await gotoReady(page, '/client/menu');
  await page.getByTestId('category-drinks').click();
  // Клик до гидрации может быть проигнорирован — повторяем до смены cart-count.
  await expect(async () => {
    await page.getByTestId('add-to-cart').first().click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
  }).toPass({ timeout: 30_000 });

  await gotoReady(page, '/client/cart');
  await page.getByTestId('channel-delivery').click();
  await page.getByTestId('checkout-name').fill('Мария');
  await page.getByTestId('checkout-phone').fill('+7 999 765-43-21');
  await page.getByTestId('checkout-address').fill('ул. Ленина, 1');
  await page.getByTestId('checkout-submit').click();

  await expect(page.getByTestId('checkout-error')).toContainText('Минимальная сумма доставки');
  // Форма остаётся открытой — заказ не отправлен (редиректа на /client/orders нет).
  await expect(page.getByTestId('checkout-form')).toBeVisible();
});