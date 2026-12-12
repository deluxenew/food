import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * Вход/регистрация клиента витрины (mock-режим): телефон без пароля,
 * одна форма на вход и регистрацию, привязка к demo-shaurma.
 */
test('гость регистрируется как клиент и попадает в меню', async ({ page }) => {
  await gotoReady(page, '/client/register');
  await expect(page.getByTestId('customer-auth-name')).toBeVisible();

  // submitWithRetry защищает от нативной отправки до гидрации (см. helpers).
  await submitWithRetry(
    page,
    'customer-auth-submit',
    (timeoutMs) => page.waitForURL(/\/client\/menu/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('customer-auth-name').fill('Иван');
        await page.getByTestId('customer-auth-phone').fill('+7 900 1234567');
      },
    },
  );

  // Сессия на месте: профиль показывает имя и роль клиента.
  await gotoReady(page, '/client/profile');
  await expect(page.locator('body')).toContainText('Иван');
  await expect(page.locator('body')).toContainText('client');
});

test('вход по телефону существующего клиента', async ({ page }) => {
  await gotoReady(page, '/client/login');
  await expect(page.getByTestId('customer-auth-form')).toBeVisible();

  await submitWithRetry(
    page,
    'customer-auth-submit',
    (timeoutMs) => page.waitForURL(/\/client\/menu/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('customer-auth-name').fill('Мария');
        await page.getByTestId('customer-auth-phone').fill('+7 900 7654321');
      },
    },
  );
});