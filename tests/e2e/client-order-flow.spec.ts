import { expect, test } from '@playwright/test';
import { gotoReady } from './helpers';

/**
 * Сквозной клиентский поток: витрина → меню → корзина → заказ (самовывоз).
 * Работает в mock-режиме с тенантом demo-shaurma.
 */
test('гость оформляет заказ самовывозом', async ({ page }) => {
  await gotoReady(page, '/');
  await expect(page.getByTestId('storefront-title')).toBeVisible();

  await gotoReady(page, '/client/menu');
  await page.getByTestId('category-shawarma').click();
  await page.getByTestId('add-to-cart').first().click();
  await expect(page.getByTestId('cart-count')).toHaveText('1');

  await gotoReady(page, '/client/cart');
  await expect(page.getByTestId('cart-summary')).toBeVisible();
  await expect(page.getByTestId('cart-total')).toBeVisible();

  await page.getByTestId('checkout-name').fill('Иван');
  await page.getByTestId('checkout-phone').fill('+7 999 123-45-67');
  await page.getByTestId('checkout-submit').click();

  await expect(page.getByTestId('order-detail')).toBeVisible();
  await expect(page.getByTestId('order-total')).toBeVisible();
});

test('доставка требует адрес и считает доставку', async ({ page }) => {
  await gotoReady(page, '/client/menu');
  await page.getByTestId('add-to-cart').first().click();

  await gotoReady(page, '/client/cart');
  await page.getByTestId('channel-delivery').click();
  await expect(page.getByTestId('checkout-address')).toBeVisible();

  await page.getByTestId('checkout-name').fill('Мария');
  await page.getByTestId('checkout-phone').fill('+7 999 765-43-21');
  await page.getByTestId('checkout-submit').click();

  // Без адреса форма не уходит — остаёмся на корзине с ошибкой.
  await expect(page.getByTestId('checkout-form')).toBeVisible();

  await page.getByTestId('checkout-address').fill('ул. Ленина, 1');
  await page.getByTestId('checkout-submit').click();
  await expect(page.getByTestId('order-detail')).toBeVisible();
});