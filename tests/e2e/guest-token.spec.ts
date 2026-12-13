import { expect, test } from '@playwright/test';
import { gotoReady } from './helpers';

/**
 * P1-1: гостевой трекинг заказа. Ссылка /client/orders/<id>?token=...
 * не должна ломать страницу; после загрузки токен убирается из адреса.
 * Mock-режим: репозиторий игнорирует токен, страница рендерит заказ ord-1.
 */
test('открытие заказа с ?token= не ломает страницу и очищает адрес', async ({ page }) => {
  await gotoReady(page, '/client/orders/ord-1?tenant=demo-shaurma&token=whatever');

  // Страница отрендерила заказ — токен не сломал загрузку.
  await expect(page.getByTestId('order-detail')).toBeVisible();

  // Токен убран из URL (сохранён локально, в истории не светится).
  await expect(page).toHaveURL(/\/client\/orders\/ord-1$/);
});