import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * R1.4c: избранное и адресная книга в mock-режиме.
 * Регистрация → ♡ на товаре → избранное в профиле переживает reload;
 * адрес добавляется в профиле и доступен в checkout-пикере.
 */
const PASSWORD = 'password123';
type Page = import('@playwright/test').Page;

async function register(page: Page, email: string): Promise<void> {
  await gotoReady(page, '/client/register');
  await submitWithRetry(
    page,
    'customer-register-submit',
    (timeoutMs) => page.waitForURL(/\/client\/menu/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('customer-register-name').fill('Клиент Избранное');
        await page.getByTestId('customer-register-email').fill(email);
        await page.getByTestId('customer-register-phone').fill('+7 900 777-88-99');
        await page.getByTestId('customer-register-password').fill(PASSWORD);
      },
    },
  );
}

test('сердечко: избранное сохраняется после reload', async ({ page }) => {
  await register(page, 'fav-ui@example.com');
  await gotoReady(page, '/client/menu');
  const heart = page.locator('[data-testid^="favorite-toggle-"]').first();
  // Клик до гидрации может быть потерян — повторяем до изменения aria-pressed.
  const deadline = Date.now() + 25_000;
  for (;;) {
    await heart.click();
    if ((await heart.getAttribute('aria-pressed')) === 'true') break;
    if (Date.now() >= deadline) throw new Error('избранное не переключилось за 25s');
  }

  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('favorites-list')).toBeVisible();
  await expect(page.locator('[data-testid^="favorite-row-"]').first()).toBeVisible();

  // Переживает reload (sessionStorage мока).
  await gotoReady(page, '/client/profile');
  await expect(page.locator('[data-testid^="favorite-row-"]').first()).toBeVisible();
});

test('адрес из профиля доступен в checkout', async ({ page }) => {
  await register(page, 'addr-ui@example.com');
  await gotoReady(page, '/client/profile');

  // Клик до гидрации ленивой страницы теряется — ретраим до появления формы.
  const deadline = Date.now() + 20_000;
  for (;;) {
    await page.getByTestId('address-add').click();
    if (await page.getByTestId('address-form-label').isVisible().catch(() => false)) break;
    if (Date.now() >= deadline) throw new Error('форма адреса не открылась за 20s');
  }
  await page.getByTestId('address-form-label').fill('Дом');
  await page.getByTestId('address-form-text').fill('ул. Тестовая, 5');
  await page.getByTestId('address-form-submit').click();
  await expect(page.locator('[data-testid^="address-row-"]').first()).toBeVisible({ timeout: 10_000 });

  await gotoReady(page, '/client/menu');
  await expect(async () => {
    await page.getByTestId('add-to-cart').first().click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
  }).toPass({ timeout: 30_000 });
  await gotoReady(page, '/client/cart');
  await page.getByTestId('channel-delivery').click();
  await expect(page.getByTestId('checkout-address-picker')).toBeVisible();
  await page.getByTestId('checkout-address-picker').selectOption({ label: 'Дом: ул. Тестовая, 5' });
  await expect(page.getByTestId('checkout-address')).toHaveValue('ул. Тестовая, 5');
  await expect(page.getByTestId('checkout-address-save')).toBeVisible();
});
