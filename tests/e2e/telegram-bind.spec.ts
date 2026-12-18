import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * R1.2c: привязка Telegram в профиле клиента (mock-режим):
 * статус «не привязан» → получить ссылку (+QR) → симуляция /start →
 * статус «привязан» → отвязать → снова «не привязан».
 */
const PASSWORD = 'password123';

type Page = import('@playwright/test').Page;

async function registerAndOpenProfile(page: Page): Promise<void> {
  await gotoReady(page, '/client/register');
  await submitWithRetry(
    page,
    'customer-register-submit',
    (timeoutMs) => page.waitForURL(/\/client\/menu/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('customer-register-name').fill('ТГ Клиент');
        await page.getByTestId('customer-register-email').fill('tg-bind@example.com');
        await page.getByTestId('customer-register-phone').fill('+7 900 888-02-02');
        await page.getByTestId('customer-register-password').fill(PASSWORD);
      },
    },
  );
  await gotoReady(page, '/client/profile');
}

test('профиль: link → simulate → linked → unlink', async ({ page }) => {
  await registerAndOpenProfile(page);
  await expect(page.getByTestId('profile-telegram')).toBeVisible();
  await expect(page.getByTestId('telegram-status')).toContainText('не привязан');

  await submitWithRetry(
    page,
    'telegram-link',
    (timeoutMs) => expect(page.getByTestId('telegram-link-url')).toBeVisible({ timeout: timeoutMs }),
    { attemptWaitMs: 1_500 },
  );
  await expect(page.getByTestId('telegram-link-url')).toContainText('t.me/mock_bot?start=');
  await expect(page.getByTestId('telegram-qr')).toBeVisible();

  await page.getByTestId('telegram-simulate').click();
  await expect(page.getByTestId('telegram-status')).toContainText('привязан', { timeout: 10_000 });
  await expect(page.getByTestId('telegram-unlink')).toBeVisible();

  await page.getByTestId('telegram-unlink').click();
  await expect(page.getByTestId('telegram-status')).toContainText('не привязан', { timeout: 10_000 });
});
