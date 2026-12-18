import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * R1.4a: повтор заказа из карточки/детали в mock-режиме — позиции снапшота
 * переносятся в корзину по актуальным ценам; счётчик корзины растёт.
 */
type Page = import('@playwright/test').Page;

async function createOrder(page: Page): Promise<string> {
  await gotoReady(page, '/client/menu');
  await expect(async () => {
    await page.getByTestId('add-to-cart').first().click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
  }).toPass({ timeout: 30_000 });

  await gotoReady(page, '/client/cart');
  await submitWithRetry(
    page,
    'checkout-submit',
    (timeoutMs) => page.waitForURL(/\/client\/orders\/[^/]+/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('checkout-name').fill('Иван Повтор');
        await page.getByTestId('checkout-phone').fill('+7 900 111-22-33');
      },
    },
  );
  return page.url();
}

test('повтор заказа из детали добавляет позиции в корзину', async ({ page }) => {
  const url = await createOrder(page);
  await expect(page.getByTestId('order-detail')).toBeVisible();
  // Заказ только что оформлен — корзина очищена (бейдж счётчика скрыт при 0).
  await expect(page.getByTestId('cart-count')).toHaveCount(0);

  const detailButton = page.locator('[data-testid^="reorder-"]').first();
  await detailButton.click();
  await expect(page.getByTestId('cart-count')).toHaveText('1', { timeout: 10_000 });
  await expect(page.getByTestId('reorder-toast')).toBeVisible();
  expect(url).toContain('/client/orders/');
});

test('повтор заказа из списка добавляет позиции в корзину', async ({ page }) => {
  await createOrder(page);
  await gotoReady(page, '/client/orders');
  const cards = page.getByTestId('order-card');
  await expect(cards.first()).toBeVisible();
  const buttons = page.locator('[data-testid^="reorder-"]');
  await buttons.first().click();
  // В списке есть и демо-заказы — повтор добавляет их количество позиций.
  await expect.poll(async () => Number(await page.getByTestId('cart-count').textContent()), { timeout: 10_000 }).toBeGreaterThan(0);
});
