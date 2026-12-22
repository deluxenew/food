import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * Фаза 4: файловый менеджер тенанта (/admin/files, mock-режим).
 *
 * - без авторизации → редирект на /admin/login (rbac-middleware);
 * - owner: пустое состояние (демо-сидов нет) → загрузка файла (диалог,
 *   категория) → карточка + usage → фильтр категорий → удаление с
 *   подтверждением;
 * - переход по сайдбар-ссылке «Файлы» (admin-nav-files);
 * - клиент → 403 (rbac).
 *
 * Паритет ошибок загрузки (413/415) и резолва imageId покрыт
 * unit-тестами (mock-files.spec.ts); здесь — сквозной UX-путь.
 */

/** 1×1 PNG — минимальный валидный файл для mock-загрузки. */
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function loginAsOwner(page: Page): Promise<void> {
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
  await expect(page.getByTestId('current-tenant')).toBeVisible();
}

test('без авторизации → редирект на логин админки', async ({ page }) => {
  await page.goto('/admin/files');
  await page.waitForURL(/\/admin\/login/, { timeout: 15_000 });
  await expect(page.getByTestId('login-email')).toBeVisible({ timeout: 10_000 });
});

test('owner: пустое состояние → загрузка → usage → фильтр → удаление', async ({ page }) => {
  await loginAsOwner(page);

  // 0. Сайдбар: ссылка «Файлы» ведёт на менеджер.
  await page.getByTestId('admin-nav-files').click();
  await page.waitForURL(/\/admin\/files/, { timeout: 10_000 });

  // 1. Пустое состояние — реестр стартует без демо-данных.
  await expect(page.getByTestId('files-empty')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('files-usage')).toContainText('Файлов: 0');

  // 2. Загрузка: диалог → категория «Баннеры» → файл → отправка.
  await page.getByTestId('file-upload-open').click();
  await expect(page.getByTestId('file-upload-category')).toBeVisible();
  await page.getByTestId('file-upload-category').selectOption('banner');
  await page.getByTestId('file-upload-input').setInputFiles({
    name: 'e2e-banner.png',
    mimeType: 'image/png',
    buffer: PNG_1X1,
  });
  await expect(page.getByTestId('file-upload-name')).toContainText('e2e-banner.png');
  await page.getByTestId('file-upload-submit').click();

  const card = page.getByTestId('file-card').filter({ hasText: 'e2e-banner.png' });
  await expect(card).toBeVisible({ timeout: 10_000 });

  // 3. Usage: файл учтён (байты + число).
  await expect(page.getByTestId('files-usage')).toContainText('Файлов: 1');

  // 4. Фильтр категорий: «Меню» прячет баннер, «Баннеры» и «Все» — показывают.
  await page.getByTestId('file-category-filter').selectOption('menu');
  await expect(page.getByTestId('files-empty')).toBeVisible();
  await page.getByTestId('file-category-filter').selectOption('banner');
  await expect(card).toBeVisible();
  await page.getByTestId('file-category-filter').selectOption('');
  await expect(card).toBeVisible();

  // 5. Удаление с подтверждением (имя файла в диалоге).
  await card.getByTestId('file-delete').click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('e2e-banner.png');
  await page.getByTestId('confirm-delete').click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('files-empty')).toBeVisible();
  await expect(page.getByTestId('files-usage')).toContainText('Файлов: 0');
});

test('клиент получает 403 на /admin/files', async ({ page }) => {
  // Регистрация клиента витрины (роль client, сессия в cookie).
  await gotoReady(page, '/client/register');
  await submitWithRetry(
    page,
    'customer-register-submit',
    (timeoutMs) => page.waitForURL(/\/client\/menu/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('customer-register-name').fill('Файлы РБАС');
        await page.getByTestId('customer-register-email').fill(`files-${Date.now()}@example.local`);
        await page.getByTestId('customer-register-phone').fill('+79001234567');
        await page.getByTestId('customer-register-password').fill('rbac-password-1');
      },
    },
  );

  const response = await page.goto('/admin/files');
  expect(response?.status()).toBe(403);
  await expect(page.getByText('Доступ запрещён')).toBeVisible();
});