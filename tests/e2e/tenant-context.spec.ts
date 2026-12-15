import { expect, test } from '@playwright/test';
import { gotoReady, waitForApp } from './helpers';

/**
 * N5: tenant-контекст — cookie sp_tenant_slug держит выбранный тенант между
 * переходами (?tenant= не нужно тащить в каждую ссылку). Mock-переключатель
 * (data-testid="tenant-switch") с R3-3 меняет тенант через URL (?tenant= в
 * query — middleware грузит тенант), страница без полной перезагрузки.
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
  await expect(page.getByTestId('product-link').first()).toContainText('Grilled Chicken Shawarma');
});

test('mock-переключатель меняет тенант «живым» образом и переживает reload', async ({ page }) => {
  await gotoReady(page, '/');
  await expect(page.getByTestId('tenant-name')).toContainText('Демо Шаурма');

  const switcher = page.getByTestId('tenant-switch');
  await expect(switcher).toBeVisible();
  // Опции подгружаются в onMounted (mock-реестр тенантов).
  await expect(switcher.locator('option')).toHaveCount(2);

  // R3-3: переключение идёт через URL (?tenant=) — middleware обновляет
  // store + cookie; страница не перезагружается, витрина перезагружается.
  await switcher.selectOption('costroma-grill');
  await expect(page.getByTestId('tenant-name')).toContainText('Кострома Гриль');
  // Reactive-ключ useAsyncData перезагружает витрину под новый тенант (N4).
  await expect(page.getByTestId('product-link').first()).toContainText('Grilled Chicken Shawarma');

  // Cookie держит тенант через полную перезагрузку.
  await page.reload();
  await waitForApp(page);
  await expect(page.getByTestId('tenant-name')).toContainText('Кострома Гриль');
});

test('R3-3: переключатель пишет ?tenant= в URL, тенант переживает навигацию хедера', async ({ page }) => {
  await gotoReady(page, '/client/menu?tenant=demo-shaurma');
  await expect(page.getByTestId('tenant-name')).toContainText('Демо Шаурма');

  await page.getByTestId('tenant-switch').selectOption('costroma-grill');

  // R3-3: смена — через навигацию, query содержит новый тенант.
  await expect(page).toHaveURL(/tenant=costroma-grill/);
  await expect(page.getByTestId('tenant-name')).toContainText('Кострома Гриль');

  // Навигация по хедеру без query — тенант остаётся из cookie.
  await page.getByTestId('cart-link').click();
  await page.waitForURL(/\/client\/cart/);
  await expect(page.getByTestId('tenant-name')).toContainText('Кострома Гриль');
});

test('R3-4: /client/orders перезагружает список при смене тенанта; деталь редиректит на список', async ({ page }) => {
  await gotoReady(page, '/client/orders');
  // demo-shaurma: 26 mock-заказов.
  await expect(page.getByTestId('order-card')).toHaveCount(26);

  await page.getByTestId('tenant-switch').selectOption('costroma-grill');
  await expect(page).toHaveURL(/tenant=costroma-grill/);
  // Список перезагружен под новый тенант: у costroma-grill 1 заказ.
  await expect(page.getByTestId('order-card')).toHaveCount(1);

  // Деталь заказа под новым тенантом.
  await page.getByTestId('order-card').first().click();
  await page.waitForURL(/\/client\/orders\/ord-/);
  await expect(page.getByTestId('order-detail')).toBeVisible();

  // Смена тенанта на детали — редирект на список (заказ принадлежит старому
  // тенанту; под новым он не находится и чужие данные не показываем).
  await page.getByTestId('tenant-switch').selectOption('demo-shaurma');
  await page.waitForURL(/\/client\/orders\/?$/);
  await expect(page.getByTestId('order-detail')).toHaveCount(0);
  // Список перезагружен под demo-shaurma.
  await expect(page.getByTestId('order-card')).toHaveCount(26);
});
