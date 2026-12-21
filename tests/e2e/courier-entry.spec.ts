import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * Курьерский вход в приложение (mock-режим): роль из /auth/me ведёт в кабинет
 * и с главной страницы, а не оставляет курьера на витрине.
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

test('курьер с главной страницы попадает в кабинет', async ({ page }) => {
  await loginCourier(page);
  await gotoReady(page, '/');
  await expect(page).toHaveURL(/\/courier$/);
  await expect(page.getByTestId('courier-feed')).toBeVisible();
});
