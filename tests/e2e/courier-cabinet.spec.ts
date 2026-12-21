import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * Кабинет курьера (mock-режим): подсказка входа, навигация и выход.
 */
type Page = import('@playwright/test').Page;

async function loginCourier(page: Page): Promise<void> {
  await gotoReady(page, '/courier/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/courier$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('courier@demo.local');
        await page.getByTestId('login-password').fill('password123');
      },
    },
  );
}

test('страница входа курьера подсказывает mock-логин', async ({ page }) => {
  await gotoReady(page, '/courier/login');
  await expect(page.getByTestId('courier-login')).toContainText('courier@');
});

test('навигация кабинета и выход', async ({ page }) => {
  await loginCourier(page);
  await expect(page.getByTestId('courier-nav')).toBeVisible();
  await expect(page.getByTestId('courier-nav-tasks')).toBeVisible();
  await expect(page.getByTestId('courier-nav-earnings')).toBeVisible();
  await expect(page.getByTestId('courier-nav-profile')).toBeVisible();

  await page.getByTestId('courier-logout').click();
  await expect(page).toHaveURL(/\/courier\/login$/);
});
