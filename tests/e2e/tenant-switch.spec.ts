import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * P0-1: корзина привязана к тенанту. Позиции одного тенанта не должны
 * появляться в корзине/заказе другого при смене ?tenant=.
 * Mock-режим: демо-тенанты demo-shaurma и costroma-grill.
 */
test('корзина изолирована между тенантами', async ({ page }) => {
  // Тенант A: добавляем товар. Клик повторяем: до гидрации обработчик не
  // прикреплён, клик — no-op (тот же класс гонки, что описан в helpers).
  // Счётчик проверяем через evaluate: бейдж существует только при count>0,
  // а locator.textContent() без элемента висит до таймаута.
  await gotoReady(page, '/client/menu?tenant=demo-shaurma');
  const addBtn = page.getByTestId('add-to-cart').first();
  const deadline = Date.now() + 30_000;
  for (;;) {
    const count = await page.evaluate(
      () => document.querySelector('[data-testid="cart-count"]')?.textContent?.trim() ?? null,
    );
    if (count === '1') break;
    if (Date.now() >= deadline) break;
    await addBtn.click({ force: true }).catch(() => {});
    await page.waitForTimeout(300);
  }
  await expect(page.getByTestId('cart-count')).toHaveText('1');

  // Тенант B: корзина пуста (чужие позиции не утекли).
  await gotoReady(page, '/client/cart?tenant=costroma-grill');
  await expect(page.getByText('Корзина пуста')).toBeVisible();

  // Возврат в тенант A: товар восстановлен из своего ключа хранилища.
  await gotoReady(page, '/client/cart?tenant=demo-shaurma');
  await expect(page.getByTestId('cart-summary')).toBeVisible();
  await expect(page.getByTestId('cart-count')).toHaveText('1');
});

test('персонал не может открыть чужую админку через ?tenant=', async ({ page }) => {
  // Мок-персонал: owner@example.local привязан к demo-shaurma.
  await gotoReady(page, '/admin/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/admin$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('owner@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );

  // Попытка открыть админку чужого тенанта → остаёмся в своём, без query.
  await gotoReady(page, '/admin?tenant=costroma-grill');
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByTestId('current-tenant')).toHaveText('Демо Шаурма');
});