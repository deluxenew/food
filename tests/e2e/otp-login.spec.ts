import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * R1.2c: вход по OTP-коду на /client/login (mock-режим).
 * Код приходит в mock-ответе otp-request и показывается подсказкой otp-mock-code.
 * Неверный код → otp-error (401); верный → сессия CUSTOMER и редирект в меню.
 */
type Page = import('@playwright/test').Page;

async function switchToOtp(page: Page): Promise<void> {
  await gotoReady(page, '/client/login');
  // Клик до гидрации может теряться — повторяем до появления поля идентификатора OTP.
  const deadline = Date.now() + 15_000;
  for (;;) {
    await page.getByTestId('customer-login-mode-otp').click();
    try {
      await expect(page.getByTestId('otp-form')).toBeVisible({ timeout: 2_500 });
      return;
    } catch {
      if (Date.now() >= deadline) throw new Error('OTP-форма не появилась за 15s');
    }
  }
}

test('OTP: неверный код → ошибка, верный → сессия и меню', async ({ page }) => {
  await switchToOtp(page);
  const phone = '+7 900 777-01-01';

  // Запрос кода (mock возвращает код в подсказке).
  await submitWithRetry(
    page,
    'otp-request',
    (timeoutMs) => expect(page.getByTestId('otp-code')).toBeVisible({ timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('otp-identifier').fill(phone);
        await page.getByTestId('otp-email').fill('otp-login@example.com');
      },
      attemptWaitMs: 1_500,
    },
  );
  const mockCode = (await page.getByTestId('otp-mock-code').textContent())?.replace('Mock-код:', '').trim();
  expect(mockCode).toMatch(/^\d{6}$/);
  const wrong = mockCode === '000000' ? '111111' : '000000';

  // Неверный код → 401 в otp-error.
  await submitWithRetry(
    page,
    'otp-verify',
    (timeoutMs) => expect(page.getByTestId('otp-error')).toBeVisible({ timeout: timeoutMs }),
    {
      fill: async () => page.getByTestId('otp-code').fill(wrong),
      attemptWaitMs: 1_500,
    },
  );
  await expect(page.getByTestId('otp-error')).toContainText('Неверный код');

  // Верный код → редирект в меню витрины.
  await submitWithRetry(
    page,
    'otp-verify',
    (timeoutMs) => page.waitForURL(/\/client\/menu/, { timeout: timeoutMs }),
    {
      fill: async () => page.getByTestId('otp-code').fill(mockCode!),
      attemptWaitMs: 1_500,
    },
  );
});
