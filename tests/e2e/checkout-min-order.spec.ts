import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * F1: доставка ниже минимальной суммы — форма показывает ошибку и заказ
 * не создаётся (mock-режим; backend отвечает 422 details.minOrder, фронт
 * теперь маппит её в текст и дополнительно проверяет корзину до POST).
 *
 * Товар выбирается по имени (самый дешёвый в меню, 40 ₽ < мин 300 ₽ зоны
 * dz-1), а не через фильтр категории: клик до гидрации может быть
 * проигнорирован, и .first() добавил бы дорогую шаурму вместо соуса.
 */
test('доставка ниже минимума: ошибка в форме, заказ не создан', async ({ page }) => {
  await gotoReady(page, '/client/menu');
  const card = page.getByTestId('product-card').filter({ hasText: 'Соус чесночный' });
  // Клик до гидрации может быть проигнорирован — повторяем до смены cart-count.
  await expect(async () => {
    await card.getByTestId('add-to-cart').click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
  }).toPass({ timeout: 30_000 });

  await gotoReady(page, '/client/cart');
  await page.getByTestId('channel-delivery').click();
  await page.getByTestId('checkout-name').fill('Мария');
  await page.getByTestId('checkout-phone').fill('+7 999 765-43-21');
  await page.getByTestId('checkout-address').fill('ул. Ленина, 1');

  // submitWithRetry: клик до гидрации = нативная отправка формы (перезагрузка,
  // ошибки нет); после гидрации = оформление с предпроверкой → checkout-error.
  await submitWithRetry(
    page,
    'checkout-submit',
    (timeoutMs) => page.getByTestId('checkout-error').waitFor({ timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('checkout-name').fill('Мария');
        await page.getByTestId('checkout-phone').fill('+7 999 765-43-21');
        await page.getByTestId('checkout-address').fill('ул. Ленина, 1');
      },
    },
  );

  await expect(page.getByTestId('checkout-error')).toContainText('Минимальная сумма доставки');
  // Форма остаётся открытой — заказ не отправлен (редиректа на /client/orders нет).
  await expect(page.getByTestId('checkout-form')).toBeVisible();
});