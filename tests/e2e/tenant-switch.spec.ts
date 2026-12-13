import { expect, test } from '@playwright/test';
import { gotoReady } from './helpers';

/**
 * P0-1: корзина привязана к тенанту. Позиции одного тенанта не должны
 * появляться в корзине/заказе другого при смене ?tenant=.
 * Mock-режим: демо-тенанты demo-shaurma и costroma-grill.
 */
test('корзина изолирована между тенантами', async ({ page }) => {
  // Тенант A: добавляем товар.
  await gotoReady(page, '/client/menu?tenant=demo-shaurma');
  await page.getByTestId('add-to-cart').first().click();
  await expect(page.getByTestId('cart-count')).toHaveText('1');

  // Тенант B: корзина пуста (чужие позиции не утекли).
  await gotoReady(page, '/client/cart?tenant=costroma-grill');
  await expect(page.getByText('Корзина пуста')).toBeVisible();

  // Возврат в тенант A: товар восстановлен из своего ключа хранилища.
  await gotoReady(page, '/client/cart?tenant=demo-shaurma');
  await expect(page.getByTestId('cart-summary')).toBeVisible();
  await expect(page.getByTestId('cart-count')).toHaveText('1');
});