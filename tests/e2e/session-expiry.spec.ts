import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * N1: истечение sp_session (15 мин) не роняет сессию — user и refreshToken
 * живут в sp_refresh (7 дней): зона остаётся авторизованной, refresh выдаёт
 * новый access. Полная очистка обеих cookie — выход в login.
 * Mock-режим: owner@example.local (tenant_owner).
 */
async function loginAsOwner(page: import('@playwright/test').Page): Promise<void> {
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
}

test('после истечения sp_session — сессия жива через sp_refresh (user цел)', async ({ page }) => {
  await loginAsOwner(page);
  await gotoReady(page, '/admin/settings/general');
  await expect(page.getByTestId('settings-branding')).toBeVisible();

  // Симуляция истечения sp_session: браузер сам удаляет cookie по maxAge,
  // здесь удаляем вручную (cookie не httpOnly — JS имеет к ней доступ).
  await page.evaluate(() => {
    document.cookie = 'sp_session=; path=/; max-age=0';
  });
  await gotoReady(page, '/admin/settings/general');

  // Не выбиты в login: тенант загружен, RBAC пропускает (роль из sp_refresh).
  await expect(page.getByTestId('settings-branding')).toBeVisible();

  // user lives in sp_refresh: email intact after access expiry.
  const refreshRaw = await page.evaluate(() =>
    document.cookie
      .split('; ')
      .find((cookie) => cookie.startsWith('sp_refresh=')) ?? null,
  );
  expect(refreshRaw).not.toBeNull();
  const body = JSON.parse(decodeURIComponent(refreshRaw!.slice('sp_refresh='.length))) as {
    refreshToken?: string;
    user?: { email?: string; role?: string };
  };
  expect(body.refreshToken).toBeTruthy();
  expect(body.user?.email).toBe('owner@example.local');
  expect(body.user?.role).toBe('tenant_owner');
});

test('очистка обеих cookie — выбит в логин админ-зоны', async ({ page }) => {
  await loginAsOwner(page);
  await page.context().clearCookies();
  await gotoReady(page, '/admin');
  await page.waitForURL(/\/admin\/login/, { timeout: 15_000 });
});