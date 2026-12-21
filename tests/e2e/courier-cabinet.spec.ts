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

/** Клик с повтором до результата (гонка гидрации в dev-режиме). */
async function clickUntil(
  page: Page,
  testId: string,
  check: (timeoutMs: number) => Promise<unknown>,
): Promise<void> {
  const deadline = Date.now() + 20_000;
  for (;;) {
    await page.getByTestId(testId).click();
    try {
      await check(2_500);
      return;
    } catch {
      if (Date.now() >= deadline) throw new Error(`clickUntil: ${testId} не дал результата за 20s`);
    }
  }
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

test('профиль курьера открывается из навигации и сохраняет имя', async ({ page }) => {
  await loginCourier(page);
  await clickUntil(page, 'courier-nav-profile', (timeoutMs) =>
    page.waitForURL(/\/courier\/profile$/, { timeout: timeoutMs }),
  );
  await expect(page.getByTestId('courier-profile')).toBeVisible();

  await clickUntil(page, 'courier-profile-edit', (timeoutMs) =>
    page.getByTestId('courier-profile-name').waitFor({ timeout: timeoutMs }),
  );
  await page.getByTestId('courier-profile-name').fill('Курьер Тест');
  await clickUntil(page, 'courier-profile-save', (timeoutMs) =>
    page.getByTestId('courier-profile').getByText('Курьер Тест').waitFor({ timeout: timeoutMs }),
  );

  await page.getByTestId('courier-nav-tasks').click();
  await expect(page.getByTestId('courier-feed')).toBeVisible();
});

test('заработок показывает разбивку по своим доставкам', async ({ page }) => {
  await loginCourier(page);
  await expect(page.getByTestId('courier-earnings-row-mct-5')).toBeVisible();
});
