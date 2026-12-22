import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * F-SA5: /platform/billing/subscriptions в mock-режиме (B-SA2-паритет) —
 * продление (+30 дней и PENDING-инвойс), отмена/восстановление статуса,
 * таблица инвойсов с фильтрами.
 */

async function loginAsPlatformAdmin(page: Page): Promise<void> {
  await gotoReady(page, '/platform/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/platform\/tenants$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('admin@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );
  await expect(page.getByTestId('platform-nav-billing')).toBeVisible();
}

/** Выбор в <select> с повтором — защита от гонки гидрации (обработчик change ещё не прикреплён). */
async function selectUntil(
  page: Page,
  testId: string,
  value: string,
  check: (timeoutMs: number) => Promise<unknown>,
): Promise<void> {
  const deadline = Date.now() + 15_000;
  for (;;) {
    await page.getByTestId(testId).selectOption(value).catch(() => undefined);
    try {
      await check(2_500);
      return;
    } catch {
      if (Date.now() >= deadline) throw new Error(`selectUntil: ${testId} не применил ${value} за 15s`);
    }
  }
}

/** Клик с повтором — защита от гонки гидрации при открытии действий. */
async function clickUntil(page: Page, testId: string, appears: (timeoutMs: number) => Promise<unknown>): Promise<void> {
  const deadline = Date.now() + 15_000;
  for (;;) {
    await page.getByTestId(testId).click({ timeout: 2_500 }).catch(() => undefined);
    try {
      await appears(2_500);
      return;
    } catch {
      if (Date.now() >= deadline) {
        throw new Error(`clickUntil: результат не достигнут за 15s (click=${testId})`);
      }
    }
  }
}

async function openBillingPage(page: Page): Promise<void> {
  await loginAsPlatformAdmin(page);
  await gotoReady(page, '/platform/billing/subscriptions');
  await expect(page.getByTestId('subscriptions-table')).toBeVisible();
}

const invoiceRows = (page: Page) => page.getByTestId('invoices-table').locator('tbody tr');

test('инвойсы: сид-таблица показывает тенантов и статусы', async ({ page }) => {
  await openBillingPage(page);
  // Сид B-SA2: demo-shaurma — 2 PAID + 1 PENDING; costroma-grill — 1 PENDING.
  await expect(invoiceRows(page)).toHaveCount(4, { timeout: 10_000 });
  await expect(page.getByTestId('invoices-table')).toContainText('Демо Шаурма');
  await expect(page.getByTestId('invoices-table')).toContainText('Кострома Гриль');
  await expect(page.getByTestId('invoices-table')).toContainText('Оплачен');
  await expect(page.getByTestId('invoices-table')).toContainText('Ожидает оплаты');
});

test('продление подписки: тост и новый PENDING-инвойс', async ({ page }) => {
  await openBillingPage(page);

  await clickUntil(page, 'platform-sub-renew-sub-1', (timeoutMs) =>
    expect(invoiceRows(page)).toHaveCount(5, { timeout: timeoutMs }),
  );
  // Тост живёт 4 секунды — проверяем сразу после мутации.
  await expect(page.getByText('Подписка продлена на 30 дней')).toBeVisible({ timeout: 2_500 });
  // Статус строки остаётся активным (продление не меняет статус на отменённый).
  await expect(page.getByTestId('platform-sub-cancel-sub-1')).toBeVisible();
});

test('отмена подписки: ConfirmDelete, бейдж «Отменена» и кнопка «Восстановить»', async ({ page }) => {
  await openBillingPage(page);

  await clickUntil(page, 'platform-sub-cancel-sub-2', (timeoutMs) =>
    expect(page.getByRole('alertdialog')).toBeVisible({ timeout: timeoutMs }),
  );
  // CANCELLED ≠ отмена тенанта — подчёркиваем в описании.
  await expect(page.getByRole('alertdialog')).toContainText('Тенант НЕ отменяется');
  await page.getByTestId('confirm-delete').click();

  // Кнопка «Отменить» заменяется на «Восстановить» — признак статуса cancelled.
  await expect(page.getByTestId('platform-sub-restore-sub-2')).toBeVisible({ timeout: 10_000 });
});

test('фильтр инвойсов по статусу оставляет только выбранный статус', async ({ page }) => {
  await openBillingPage(page);

  await selectUntil(page, 'invoices-filter-status', 'PENDING', (timeoutMs) =>
    expect(invoiceRows(page)).toHaveCount(2, { timeout: timeoutMs }),
  );
  // Сид: 2 PENDING (demo-shaurma текущий + costroma-grill).
  // Заголовок колонки «Оплачен» присутствует всегда — проверяем отсутствие в строках.
  await expect(
    page.getByTestId('invoices-table').locator('tbody').getByText('Оплачен', { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByTestId('invoices-table')).toContainText('Ожидает оплаты');
});

test('фильтр инвойсов по тенанту сужает список', async ({ page }) => {
  await openBillingPage(page);

  const optionValue = await page
    .getByTestId('invoices-filter-tenant')
    .locator('option', { hasText: 'Кострома Гриль' })
    .getAttribute('value');
  if (!optionValue) throw new Error('option «Кострома Гриль» не найден');
  await selectUntil(page, 'invoices-filter-tenant', optionValue, (timeoutMs) =>
    expect(invoiceRows(page)).toHaveCount(1, { timeout: timeoutMs }),
  );
  await expect(page.getByTestId('invoices-table')).not.toContainText('Демо Шаурма');
});