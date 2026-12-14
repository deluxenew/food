import { expect, test } from '@playwright/test';
import { gotoReady, waitForApp } from './helpers';

/**
 * N5: tenant-контекст — cookie sp_tenant_slug держит выбранный тенант между
 * переходами (?tenant= не нужно тащить в каждую ссылку), mock-переключатель
 * (data-testid="tenant-switch") меняет тенант «живым» образом без перезагрузки.
 * Mock-режим: default — demo-shaurma, второй тенант — costroma-grill.
 */

test('?tenant= запоминается через cookie и переживает навигацию по хедеру', async ({ page }) => {
  await gotoReady(page, '/?tenant=costroma-grill');
  await expect(page.getByTestId('tenant-name')).toContainText('Кострома Гриль');

  // Навигация по хедеру без query — тенант остаётся из cookie.
  // exact: true — чтобы не поймать «Открыть меню»/«Всё меню →» на странице.
  await page.getByRole('link', { name: 'Меню', exact: true }).click();
  await page.waitForURL(/\/client\/menu/);
  await expect(page.getByTestId('tenant-name')).toContainText('Кострома Гриль');
  // Меню уже нового тенанта (не default-тенанта).
  await expect(page.getByTestId('product-link').first()).toContainText('Гриль-шаурма с курицей');
});

test('mock-переключатель меняет тенант «живым» образом и переживает reload', async ({ page }) => {
  await gotoReady(page, '/');
  await expect(page.getByTestId('tenant-name')).toContainText('Демо Шаурма');

  const switcher = page.getByTestId('tenant-switch');
  await expect(switcher).toBeVisible();
  // Опции подгружаются в onMounted (mock-реестр тенантов).
  await expect(switcher.locator('option')).toHaveCount(2);

  // «Живое» переключение: без перезагрузки страницы, только store + cookie.
  await switcher.selectOption('costroma-grill');
  await expect(page.getByTestId('tenant-name')).toContainText('Кострома Гриль');
  // Reactive-ключ useAsyncData перезагружает витрину под новый тенант (N4).
  await expect(page.getByTestId('product-link').first()).toContainText('Гриль-шаурма с курицей');

  // Cookie держит тенант через полную перезагрузку.
  await page.reload();
  await waitForApp(page);
  await expect(page.getByTestId('tenant-name')).toContainText('Кострома Гриль');
});
