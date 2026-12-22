import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * R1.1b: курьерский кабинет (mock-режим) — логин курьера → лента →
 * accept свободной доставки → цепочка статусов → заработок; чужая → 404;
 * без сессии /courier редиректит на /courier/login.
 * Mock-курьер: courier@demo.local (роль courier), пароль от 8 символов (S16).
 */
type Page = import('@playwright/test').Page;

/** Клик с повтором до появления результата (гонка гидрации, как в profile-спеках). */
async function clickUntil(
  page: Page,
  testId: string,
  check: (attemptWaitMs: number) => Promise<unknown>,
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

test('без сессии /courier редиректит на логин курьера', async ({ page }) => {
  await gotoReady(page, '/courier');
  await expect(page.getByTestId('courier-login')).toBeVisible();
});

test('логин → лента → accept → статусная цепочка → заработок', async ({ page }) => {
  await loginCourier(page);

  await expect(page.getByTestId('courier-feed')).toBeVisible();
  await expect(page.getByTestId('courier-card-mct-3')).toBeVisible();
  // Сид-заработок: одна доставленная (mct-5).
  await expect(page.getByTestId('courier-earnings')).toContainText('Доставок: 1');

  // Принять свободную доставку.
  await clickUntil(page, 'courier-accept-mct-3', (timeoutMs) =>
    expect(page.getByTestId('courier-status-mct-3')).toBeVisible({ timeout: timeoutMs }),
  );

  // Цепочка: Забрал → В пути → Доставлено; после доставки заработок вырос.
  await clickUntil(page, 'courier-status-mct-3', (timeoutMs) =>
    expect(page.getByTestId('courier-status-mct-3')).toContainText('В пути', { timeout: timeoutMs }),
  );
  await clickUntil(page, 'courier-status-mct-3', (timeoutMs) =>
    expect(page.getByTestId('courier-status-mct-3')).toContainText('Доставлено', { timeout: timeoutMs }),
  );
  await clickUntil(page, 'courier-status-mct-3', (timeoutMs) =>
    expect(page.getByTestId('courier-earnings')).toContainText('Доставок: 2', { timeout: timeoutMs }),
  );

  // Деталь своей доставки показывает карточку и историю.
  await page.getByTestId('courier-card-mct-3').getByText('Подробнее').click();
  await expect(page.getByTestId('courier-detail')).toBeVisible();
  await expect(page.getByTestId('courier-detail')).toContainText('Доставлено');
});

test('чужая доставка в кабинете недоступна (404-состояние)', async ({ page }) => {
  await loginCourier(page);
  await gotoReady(page, '/courier/delivery/mct-4');
  await expect(page.getByTestId('courier-detail-error')).toBeVisible();
  await expect(page.getByTestId('courier-detail-error')).toContainText('Доставка не найдена');
});
