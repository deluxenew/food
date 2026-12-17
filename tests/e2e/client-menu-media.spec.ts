import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * A7: медиа-блоки витрины.
 *
 * Seed mock-меню не содержит фото (imageUrl: null у всех товаров), поэтому:
 * - плитка иконки проверяется на демо-категориях и товарах demo-shaurma;
 * - фото-товар создаётся через админку с загрузкой файла (mock uploadPhoto
 *   отдаёт data URL) и проверяется на витрине.
 */

/** 1×1 PNG — минимальный валидный файл для mock uploadPhoto. */
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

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

test('витрина: иконки категорий и плитка иконки у товара без фото', async ({ page }) => {
  await gotoReady(page, '/client/menu');

  // 1. Чипы категорий: иконка перед названием (seed: icon у всех категорий).
  await expect(page.getByTestId('category-icon-shawarma')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('category-icon-drinks')).toBeVisible();
  // Кнопка «Все» — служебная иконка.
  await expect(page.getByTestId('category-all-icon')).toBeVisible();

  // 2. Товар без фото, но с иконкой (seed: «Шаурма с курицей», burrito) — плитка.
  const iconCard = page.getByTestId('product-card').filter({ hasText: 'Шаурма с курицей' });
  await expect(iconCard.getByTestId('product-card-icon')).toBeVisible();
  await expect(iconCard.getByTestId('product-card-image')).toHaveCount(0);

  // 3. Товар без фото и без иконки — та же плитка (DEFAULT_ICON внутри).
  const defaultCard = page.getByTestId('product-card').filter({ hasText: 'Шаурма с говядиной острая' });
  await expect(defaultCard.getByTestId('product-card-icon')).toBeVisible();
});

test('витрина: фото-товар показывает img (фото приоритетнее иконки)', async ({ page }) => {
  // 1. Создание фото-товара в админке: загрузка PNG → mock отдаёт data URL.
  await loginAsTenantStaff(page);
  await gotoReady(page, '/admin/menu/products');
  await expect(page.getByTestId(/^product-edit-/).first()).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('product-create-open').click();
  await expect(page.getByTestId('product-form')).toBeVisible({ timeout: 10_000 });
  await submitWithRetry(
    page,
    'product-submit',
    (t) => expect(page.getByTestId('product-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('product-name').fill('E2E Photo Burger');
        await page.getByTestId('product-price').fill('250');
        await page.getByTestId('product-photo').setInputFiles({
          name: 'photo.png',
          mimeType: 'image/png',
          buffer: PNG_1X1,
        });
        // Ждём превью (imageUrl установлен) до сабмита — иначе гонка с FileReader.
        await expect(page.getByTestId('product-photo-preview')).toBeVisible({ timeout: 10_000 });
      },
    },
  );

  // 2. Витрина: img (data URL), loading=lazy; иконка-плитка не рендерится.
  await gotoReady(page, '/client/menu');
  const card = page.getByTestId('product-card').filter({ hasText: 'E2E Photo Burger' });
  await expect(card).toBeVisible({ timeout: 10_000 });
  const img = card.getByTestId('product-card-image');
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute('src', /^data:image\/png/);
  await expect(img).toHaveAttribute('loading', 'lazy');
  await expect(card.getByTestId('product-card-icon')).toHaveCount(0);

  // 3. Уборка: удалить товар.
  await gotoReady(page, '/admin/menu/products');
  const row = page.getByTestId('products-table').locator('tr', { hasText: 'E2E Photo Burger' });
  await row.getByTestId(/^product-delete-/).click();
  await page.getByTestId('confirm-delete').click();
  await expect(row).toHaveCount(0);
});