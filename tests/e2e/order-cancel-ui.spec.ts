import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * R1.5b: отмена заказа клиентом в UI (mock-режим, demo-shaurma).
 * Гость оформляет заказ → на детали появляется «Отменить заказ» →
 * причина → подтверждение → статус «Отменён», кнопка исчезает.
 */
type Page = import('@playwright/test').Page;

async function createOrder(page: Page): Promise<void> {
  await gotoReady(page, '/client/menu');
  await expect(async () => {
    await page.getByTestId('add-to-cart').first().click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
  }).toPass({ timeout: 30_000 });

  await gotoReady(page, '/client/cart');
  await submitWithRetry(
    page,
    'checkout-submit',
    (timeoutMs) => page.waitForURL(/\/client\/orders\//, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('checkout-name').fill('Клиент Отмены');
        await page.getByTestId('checkout-phone').fill('+7 900 555-44-33');
      },
    },
  );
  await expect(page.getByTestId('order-detail')).toBeVisible();
}

test('клиент отменяет свежий заказ с причиной', async ({ page }) => {
  await createOrder(page);

  const button = page.getByRole('button', { name: 'Отменить заказ' });
  await expect(button).toBeVisible();
  await button.click();
  await page.locator('[data-testid^="order-cancel-reason-"]').fill('Передумал');
  await page.locator('[data-testid^="order-cancel-confirm-"]').click();

  await expect(page.getByTestId('order-detail')).toContainText('Отменён');
  await expect(page.getByRole('button', { name: 'Отменить заказ' })).toHaveCount(0);
});

test('пустая причина → 422; повтор отмены недоступен', async ({ page }) => {
  await createOrder(page);

  await page.getByRole('button', { name: 'Отменить заказ' }).click();
  await page.locator('[data-testid^="order-cancel-confirm-"]').click();
  await expect(page.locator('[data-testid^="order-cancel-error-"]')).toContainText('причину отмены');

  await page.locator('[data-testid^="order-cancel-reason-"]').fill('Закрыл заказ');
  await page.locator('[data-testid^="order-cancel-confirm-"]').click();
  await expect(page.getByTestId('order-detail')).toContainText('Отменён');
  await expect(page.locator('[data-testid^="order-cancel-reason-"]')).toHaveCount(0);
});
