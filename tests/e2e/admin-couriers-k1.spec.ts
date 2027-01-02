import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * K1 (mock-режим): страница «Курьеры» — вкладки допуска, решения владельца
 * (approve/reject с причиной/block/unblock), карта рабочих зон.
 * Мок-мутации живут в клиентском контексте — каждый тест изолирован.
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

async function openCouriers(page: Page, email: string): Promise<void> {
  await loginAs(page, email);
  await gotoReady(page, '/admin/delivery/couriers');
  await expect(page.getByTestId('couriers-table')).toBeVisible();
}

test('владелец: approve заявки → курьер в «Активные», бейдж «Допущен»', async ({ page }) => {
  await openCouriers(page, 'owner@example.local');

  // Вкладка «Заявки» активна по умолчанию: заявка cr-5 с кнопкой одобрения.
  await expect(page.getByTestId('courier-approve-cr-5')).toBeVisible();
  await page.getByTestId('courier-approve-cr-5').click();

  // Курьер покидает вкладку заявок (переход выполнен).
  await expect(page.getByTestId('courier-approve-cr-5')).toBeHidden();

  await page.getByTestId('couriers-tab-approved').click();
  await expect(page.getByTestId('approval-cell-cr-5')).toContainText('Допущен');
});

test('владелец: reject с причиной → «Заблокированные», причина видна', async ({ page }) => {
  await openCouriers(page, 'owner@example.local');

  await page.getByTestId('courier-reject-cr-7').click();
  await expect(page.getByTestId('courier-reason-input')).toBeVisible();
  await page.getByTestId('courier-reason-input').fill('Не пришёл на собеседование');
  await page.getByTestId('courier-reason-confirm').click();

  // Заявка исчезает из «Заявок».
  await expect(page.getByTestId('courier-reject-cr-7')).toBeHidden();

  await page.getByTestId('couriers-tab-blocked').click();
  await expect(page.getByTestId('approval-cell-cr-7')).toContainText('Отклонён');
  await expect(page.getByTestId('approval-reason-cr-7')).toContainText('Не пришёл на собеседование');
  // Повторное решение для отклонённого недоступно.
  await expect(page.locator('[data-testid^="courier-approve-"]')).toHaveCount(0);
});

test('владелец: unblock заблокированного → «Допущен»', async ({ page }) => {
  await openCouriers(page, 'owner@example.local');

  await page.getByTestId('couriers-tab-blocked').click();
  await expect(page.getByTestId('courier-unblock-cr-6')).toBeVisible();
  await expect(page.getByTestId('approval-reason-cr-6')).toContainText('Систематические опоздания');
  await page.getByTestId('courier-unblock-cr-6').click();
  await expect(page.getByTestId('courier-unblock-cr-6')).toBeHidden();

  await page.getByTestId('couriers-tab-approved').click();
  await expect(page.getByTestId('approval-cell-cr-6')).toContainText('Допущен');
});

test('менеджер: решения допуска видит, но block/unblock скрыты (только владелец)', async ({ page }) => {
  await openCouriers(page, 'manager@example.local');

  // approve/reject доступны менеджеру (backend CourierDirectoryController: OWNER+MANAGER).
  await expect(page.getByTestId('courier-approve-cr-5')).toBeVisible();

  // block/unblock — только TENANT_OWNER: кнопок нет ни на одной вкладке.
  await page.getByTestId('couriers-tab-approved').click();
  await expect(page.locator('[data-testid^="courier-block-"]')).toHaveCount(0);
  await page.getByTestId('couriers-tab-blocked').click();
  await expect(page.locator('[data-testid^="courier-unblock-"]')).toHaveCount(0);
});

test('карта зон: курьерские полигоны ↔ зона доставки точки', async ({ page }) => {
  await openCouriers(page, 'owner@example.local');

  await expect(page.getByTestId('zones-map-schematic')).toBeVisible();
  // Вид «Зоны курьеров»: у cr-1/cr-2 есть рабочая зона (демо-полигон).
  await expect(page.getByTestId('zone-polygon-cr-1')).toBeVisible();

  await page.getByTestId('zones-view-tenant').click();
  await expect(page.getByTestId('zone-polygon-tenant')).toBeVisible();
  await expect(page.getByTestId('zone-polygon-cr-1')).toHaveCount(0);
});