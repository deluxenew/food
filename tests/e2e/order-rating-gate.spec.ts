import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

type Page = import('@playwright/test').Page;

/** Персонал demo-shaurma (tenant_owner): редирект после входа — /admin. */
async function loginAsOwner(page: Page): Promise<void> {
  await gotoReady(page, '/admin/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/admin\/?(?:\?|$)/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('owner@example.local');
        await page.getByTestId('login-password').fill('password123');
      },
    },
  );
}

/** Платформенный админ: вход через /platform/login, редирект — /platform/tenants. */
async function loginAsPlatform(page: Page): Promise<void> {
  await gotoReady(page, '/platform/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/platform\/tenants/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('admin@example.local');
        await page.getByTestId('login-password').fill('password123');
      },
    },
  );
}

/**
 * F6: блок «Оцените доставку» больше не показывается на статусе «В доставке».
 * ord-4 — mock-доставка delivering. Позитивная ветка (completed → оценка
 * видна) покрыта юнит-тестом canRateOrder: mock-стейт заказов пересоздаётся
 * на каждый полный reload страницы, мутация статуса через админку не
 * доезжает до клиентской вкладки (паритет: backend персистентен, mock — нет).
 */
test('F6: оценка не показывается, пока заказ в доставке', async ({ page }) => {
  await gotoReady(page, '/client/orders/ord-4?tenant=demo-shaurma');
  await expect(page.getByTestId('order-detail')).toBeVisible();
  await expect(page.getByTestId('order-rating')).toHaveCount(0);
});

/**
 * F5: /tenant-required не дёргает /platform/tenants (403/SSR-ошибка) для
 * ролей не-SUPER_ADMIN; платформенному администратору список виден.
 */
test('F5: список точек гейтится ролью на /tenant-required', async ({ page }) => {
  await loginAsOwner(page);
  await gotoReady(page, '/tenant-required');
  await expect(page.getByTestId('tenant-list-gated')).toBeVisible();
  await expect(page.getByTestId('tenant-choice')).toHaveCount(0);

  await loginAsPlatform(page);
  await gotoReady(page, '/tenant-required');
  await expect(page.getByTestId('tenant-choice').first()).toBeVisible();
  await expect(page.getByTestId('tenant-list-gated')).toHaveCount(0);
});