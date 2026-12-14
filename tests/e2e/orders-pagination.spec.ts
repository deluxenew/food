import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * N8: пагинация заказов админки. Mock-данные: 26 заказов demo-shaurma
 * (6 базовых + 20 фоллеров), по 20 на страницу → 2 страницы.
 * data-testid="orders-pagination" виден только при >1 странице.
 */
test('пагинация заказов: 26 mock-заказов делятся на 2 страницы', async ({ page }) => {
  await gotoReady(page, '/admin/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/admin\/?$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('owner@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );

  await page.getByTestId('admin-nav-orders').click();
  await expect(page.getByTestId('order-card').first()).toBeVisible();

  // Пагинация видна: 26 заказов > 20 на страницу.
  await expect(page.getByTestId('orders-pagination')).toBeVisible();
  await expect(page.getByTestId('order-card')).toHaveCount(20);

  // Вторая страница — остаток (6 заказов).
  await page.getByTestId('orders-pagination').getByRole('button', { name: '2' }).click();
  await expect(page.getByTestId('order-card')).toHaveCount(6);
});