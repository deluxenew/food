import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

async function loginAsTenantStaff(page: Page): Promise<void> {
  await gotoReady(page, '/admin/login');
  // submitWithRetry защищает от нативной отправки до гидрации (см. helpers).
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
  await expect(page.getByTestId('current-tenant')).toBeVisible();
}

/**
 * Клик с повтором — защита от гонки гидрации при открытии модалок.
 *
 * Кнопки рендерятся на SSR, но обработчик Vue прикрепляется после гидрации:
 * клик до этого момента ничего не делает. Поэтому кликаем до дедлайна и
 * проверяем результат через `appears` (например, появление формы модалки).
 */
async function clickUntil(
  page: Page,
  target: Locator | string,
  appears: (attemptWaitMs: number) => Promise<unknown>,
  opts?: { maxWaitMs?: number; attemptWaitMs?: number },
): Promise<void> {
  const maxWaitMs = opts?.maxWaitMs ?? 15_000;
  const attemptWaitMs = opts?.attemptWaitMs ?? 2_500;
  const locator = typeof target === 'string' ? page.getByTestId(target) : target;
  const deadline = Date.now() + maxWaitMs;

  for (;;) {
    await locator.click({ timeout: attemptWaitMs }).catch(() => undefined);
    try {
      await appears(attemptWaitMs);
      return;
    } catch {
      if (Date.now() >= deadline) {
        throw new Error(`clickUntil: результат не достигнут за ${maxWaitMs}ms (click=${String(target)})`);
      }
    }
  }
}

/** Строка таблицы товаров с указанным названием. */
function productRow(page: Page, name: string): Locator {
  return page.getByTestId('products-table').locator('tr', { hasText: name });
}

test('полный CRUD меню: категория → товар 250 ₽ → витрина → смена цены → удаление', async ({ page }) => {
  await loginAsTenantStaff(page);

  // 1. Создание категории.
  await gotoReady(page, '/admin/menu/categories');
  await expect(page.getByTestId(/^category-edit-/).first()).toBeVisible({ timeout: 15_000 });
  await clickUntil(page, 'category-create-open', (t) =>
    expect(page.getByTestId('category-form')).toBeVisible({ timeout: t }),
  );
  await page.getByTestId('category-name').fill('E2E Category');
  await page.getByTestId('category-submit').click();
  // Модалка закрыта — создание прошло успешно.
  await expect(page.getByTestId('category-form')).toHaveCount(0);
  await expect(page.getByText('E2E Category', { exact: true })).toBeVisible();

  // 2. Дубликат slug → ошибка формы (баннер внутри модалки).
  await clickUntil(page, 'category-create-open', (t) =>
    expect(page.getByTestId('category-form')).toBeVisible({ timeout: t }),
  );
  await page.getByTestId('category-name').fill('E2E Category Two');
  await page.getByTestId('category-slug').fill('e2e-category');
  await page.getByTestId('category-submit').click();
  await expect(page.getByTestId('admin-error')).toContainText('уже существует');
  await page.getByTestId('category-cancel').click();

  // 3. Создание товара за 250 ₽.
  await gotoReady(page, '/admin/menu/products');
  await expect(page.getByTestId(/^product-edit-/).first()).toBeVisible({ timeout: 15_000 });
  await clickUntil(page, 'product-create-open', (t) =>
    expect(page.getByTestId('product-form')).toBeVisible({ timeout: t }),
  );
  await submitWithRetry(
    page,
    'product-submit',
    (t) => expect(page.getByTestId('product-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('product-name').fill('E2E Probe Burger');
        await page.getByTestId('product-price').fill('250');
      },
    },
  );
  await expect(productRow(page, 'E2E Probe Burger')).toBeVisible();

  // 4. Витрина видит товар и цену «250,00 ₽».
  await gotoReady(page, '/client/menu');
  const card = page.getByTestId('product-card').filter({ hasText: 'E2E Probe Burger' });
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(card).toContainText('250,00');

  // 5. Смена цены на 300 ₽.
  await gotoReady(page, '/admin/menu/products');
  const editButton = productRow(page, 'E2E Probe Burger').getByTestId(/^product-edit-/);
  await clickUntil(page, editButton, (t) => expect(page.getByTestId('product-form')).toBeVisible({ timeout: t }));
  await submitWithRetry(
    page,
    'product-submit',
    (t) => expect(page.getByTestId('product-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('product-price').fill('300');
      },
    },
  );
  await expect(productRow(page, 'E2E Probe Burger')).toContainText('300,00');

  await gotoReady(page, '/client/menu');
  const editedCard = page.getByTestId('product-card').filter({ hasText: 'E2E Probe Burger' });
  await expect(editedCard).toBeVisible({ timeout: 10_000 });
  await expect(editedCard).toContainText('300,00');

  // 6. Удаление товара через подтверждение.
  await gotoReady(page, '/admin/menu/products');
  const deleteButton = productRow(page, 'E2E Probe Burger').getByTestId(/^product-delete-/);
  await clickUntil(page, deleteButton, (t) => expect(page.getByTestId('confirm-delete')).toBeVisible({ timeout: t }));
  await page.getByTestId('confirm-delete').click();
  await expect(productRow(page, 'E2E Probe Burger')).toHaveCount(0);

  // 7. Витрина больше не показывает товар.
  await gotoReady(page, '/client/menu');
  await expect(page.getByTestId('product-card').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('product-card').filter({ hasText: 'E2E Probe Burger' })).toHaveCount(0);
});