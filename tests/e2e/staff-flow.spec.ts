import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * R1.3b: страница персонала (mock-режим) — приглашение → принятие инвайта →
 * смена роли; MANAGER (read-only) не видит мутаций.
 */
type Page = import('@playwright/test').Page;

async function loginAs(page: Page, email: string): Promise<void> {
  await gotoReady(page, '/admin/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/admin\/?(?:\?|$)/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill(email);
        await page.getByTestId('login-password').fill('password123');
      },
    },
  );
}

test('владелец: инвайт → принятие → сотрудник в списке', async ({ page }) => {
  await loginAs(page, 'owner@example.local');
  await gotoReady(page, '/admin/settings/staff');
  await expect(page.getByTestId('staff-list')).toBeVisible();

  await page.getByTestId('staff-invite').click();
  await page.getByTestId('staff-invite-contact').fill('e2e-staff@example.com');
  await page.getByTestId('staff-invite-submit').click();
  await expect(page.getByTestId('staff-invite-link')).toBeVisible();
  const href = await page.getByTestId('staff-invite-link').locator('a').getAttribute('href');
  expect(href).toContain('/admin/accept-invite?code=');
  await page.getByTestId('staff-invite-close').click();

  // Открываем инвайт в том же контексте (мок хранится в sessionStorage).
  await gotoReady(page, href!);
  await page.getByTestId('accept-invite-name').fill('E2E Сотрудник');
  await page.getByTestId('accept-invite-password').fill('password123');
  await page.getByTestId('accept-invite-submit').click();
  await page.waitForURL(/\/admin\/login/, { timeout: 10_000 });

  await loginAs(page, 'owner@example.local');
  await gotoReady(page, '/admin/settings/staff');
  await expect(page.getByText('E2E Сотрудник')).toBeVisible({ timeout: 10_000 });
});

test('менеджер видит список, но не кнопки мутаций', async ({ page }) => {
  await loginAs(page, 'manager@example.local');
  await gotoReady(page, '/admin/settings/staff');
  await expect(page.getByTestId('staff-list')).toBeVisible();
  await expect(page.getByTestId('staff-invite')).toHaveCount(0);
  await expect(page.getByTestId('staff-readonly')).toBeVisible();
});
