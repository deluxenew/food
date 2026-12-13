import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * RBAC: роли client и platform_admin не имеют доступа к /admin/* —
 * rbac-middleware отдаёт 403 (не редиректит, т.к. пользователь авторизован).
 */

test('клиент получает 403 на /admin', async ({ page }) => {
  // Регистрация клиента витрины (роль client, сессия в cookie).
  await gotoReady(page, '/client/register');
  await submitWithRetry(
    page,
    'customer-register-submit',
    (timeoutMs) => page.waitForURL(/\/client\/menu/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('customer-register-name').fill('РБАС Тест');
        await page.getByTestId('customer-register-email').fill(`rbac-${Date.now()}@example.local`);
        await page.getByTestId('customer-register-phone').fill('+79001234567');
        await page.getByTestId('customer-register-password').fill('rbac-password-1');
      },
    },
  );

  const response = await page.goto('/admin');
  expect(response?.status()).toBe(403);
  await expect(page.getByText('Доступ запрещён')).toBeVisible();
});

test('platform_admin получает 403 на /admin', async ({ page }) => {
  // Вход в платформу: admin@* → platform_admin, цель /platform/tenants.
  await gotoReady(page, '/platform/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/platform\/tenants/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('admin@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );

  const response = await page.goto('/admin');
  expect(response?.status()).toBe(403);
  await expect(page.getByText('Доступ запрещён')).toBeVisible();
});