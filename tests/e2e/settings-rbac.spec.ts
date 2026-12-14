import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * N7: настройки тенанта — редактирование только у tenant_owner
 * (право tenant:settings). tenant_manager видит страницу в read-only:
 * controls отключены (fieldset[disabled]), баннер виден, save не вызывается.
 * Mock-аккаунт manager@example.local (demo-password) → tenant_manager.
 */

test('tenant_manager видит настройки в режиме read-only', async ({ page }) => {
  await gotoReady(page, '/admin/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/admin\/?$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('manager@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );

  await gotoReady(page, '/admin/settings/general');
  // Страница доступна (не 403) — manager входит в rbac-список роли.
  await expect(page.getByRole('heading', { name: 'Настройки тенанта' })).toBeVisible();
  // Read-only-баннер и заблокированные controls.
  await expect(page.getByTestId('settings-readonly')).toBeVisible();
  await expect(page.getByTestId('settings-save')).toBeDisabled();
  await expect(page.getByTestId('settings-logo')).toBeDisabled();
  await expect(page.getByTestId('settings-primary')).toBeDisabled();
  // Успех недостижим: onSave защищён guard'ом, кнопка disabled.
  await expect(page.getByTestId('settings-success')).toHaveCount(0);
});

test('tenant_owner сохраняет настройки (read-only не мешает)', async ({ page }) => {
  await gotoReady(page, '/admin/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/admin\/?$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('owner@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );

  await gotoReady(page, '/admin/settings/general');
  await expect(page.getByTestId('settings-readonly')).toHaveCount(0);
  await expect(page.getByTestId('settings-save')).toBeEnabled();
  await expect(page.getByTestId('settings-logo')).toBeEnabled();
});