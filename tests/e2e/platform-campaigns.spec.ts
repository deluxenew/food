import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * F-SA7: /platform/ads/global-campaigns в mock-режиме (B-SA4-паритет) —
 * создание кампании (модалка + клиент-валидация), пауза/возобновление,
 * удаление через ConfirmDelete, CTR-колонка из агрегата статистики,
 * аудит campaign.deleted после удаления.
 */

async function openCampaignsPage(page: Page): Promise<void> {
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
  await expect(page.getByTestId('platform-nav-ads')).toBeVisible();
  await gotoReady(page, '/platform/ads/global-campaigns');
  await expect(page.getByTestId('platform-campaigns-table')).toBeVisible();
}

test('платформенные кампании: сид-строка и CTR из агрегата', async ({ page }) => {
  await openCampaignsPage(page);

  const table = page.getByTestId('platform-campaigns-table');
  await expect(table).toContainText('Shawarma Platform');
  // camp-4: 190/5200*100 = 3.65% (округление до 2 знаков — паритет backend).
  await expect(table).toContainText('3.65%');
});

test('создание: имя из пробелов → клиент-валидация, модалка не закрывается', async ({ page }) => {
  await openCampaignsPage(page);

  await page.getByTestId('platform-campaign-create').click();
  // Пустое поле блокирует нативный required; пробелы доходят до onCreate (trim → пусто).
  await page.getByTestId('platform-campaign-name').fill('   ');
  await page.getByTestId('platform-campaign-submit').click();

  await expect(page.getByTestId('platform-campaign-form')).toContainText('от 1 до 200 символов');
  await expect(page.getByTestId('platform-campaign-name')).toBeVisible();
});

test('создание кампании: модалка → строка в таблице', async ({ page }) => {
  await openCampaignsPage(page);

  await page.getByTestId('platform-campaign-create').click();
  await submitWithRetry(
    page,
    'platform-campaign-submit',
    async () => {
      await expect(page.getByTestId('platform-campaigns-table')).toContainText('E2E-кампания');
    },
    {
      fill: async () => {
        await page.getByTestId('platform-campaign-name').fill('E2E-кампания');
        await page.getByTestId('platform-campaign-type').selectOption('POPUP');
        await page.getByTestId('platform-campaign-placement').selectOption('PROMO_PAGE');
      },
    },
  );
});

test('пауза и возобновление кампании', async ({ page }) => {
  await openCampaignsPage(page);

  await page.getByTestId('platform-campaign-pause-camp-4').click();
  await expect(page.getByTestId('platform-campaigns-table')).toContainText('Пауза');
  await expect(page.getByTestId('platform-campaign-resume-camp-4')).toBeVisible();

  await page.getByTestId('platform-campaign-resume-camp-4').click();
  await expect(page.getByTestId('platform-campaigns-table')).toContainText('Активна');
  await expect(page.getByTestId('platform-campaign-pause-camp-4')).toBeVisible();
});

test('удаление кампании через ConfirmDelete', async ({ page }) => {
  await openCampaignsPage(page);

  await page.getByTestId('platform-campaign-delete-camp-4').click();
  await expect(page.getByTestId('confirm-delete')).toBeVisible();
  await page.getByTestId('confirm-delete').click();

  await expect(page.getByTestId('platform-campaign-delete-camp-4')).toHaveCount(0);
});

test('после удаления аудит содержит campaign.deleted', async ({ page }) => {
  await openCampaignsPage(page);

  await page.getByTestId('platform-campaign-delete-camp-4').click();
  await page.getByTestId('confirm-delete').click();
  await expect(page.getByTestId('platform-campaign-delete-camp-4')).toHaveCount(0);

  // SPA-навигация по сайдбару: mock-состояние сохраняется.
  await page.getByTestId('platform-nav-audit').click();
  await expect(page.getByTestId('audit-log-table')).toContainText('campaign.deleted');
});