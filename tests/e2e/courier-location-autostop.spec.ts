import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

type Page = import('@playwright/test').Page;

/** Клик с повтором до появления результата (гонка гидрации, как в courier-flow). */
async function clickUntil(
  page: Page,
  testId: string,
  check: (attemptWaitMs: number) => Promise<unknown>,
): Promise<void> {
  const deadline = Date.now() + 20_000;
  for (;;) {
    await page.getByTestId(testId).click();
    try {
      await check(2_500);
      return;
    } catch {
      if (Date.now() >= deadline) throw new Error(`clickUntil: ${testId} не дал результата за 20s`);
    }
  }
}

async function loginCourier(page: Page): Promise<void> {
  await gotoReady(page, '/courier/login');
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/courier$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('courier@demo.local');
        await page.getByTestId('login-password').fill('password123');
      },
    },
  );
}

/**
 * F8: автостоп публикации при завершении доставки. Если watch не остановлен,
 * следующая публикация (через 5 с троттла) упадёт в 409 mock-репозитория
 * («Геопозиция доступна только для активной доставки») — ошибка видна.
 */
test.use({
  permissions: ['geolocation'],
  geolocation: { latitude: 55.76, longitude: 37.62 },
});

test('после «Доставлено» публикация позиции останавливается', async ({ page }) => {
  await loginCourier(page);
  await gotoReady(page, '/courier/delivery/mct-1');
  await expect(page.getByTestId('courier-detail')).toBeVisible();

  // Включаем геопозицию (permission granted → watch стартует сразу).
  await clickUntil(page, 'courier-location-toggle', (timeoutMs) =>
    expect(page.getByTestId('courier-location-sent')).toContainText('55.76000', { timeout: timeoutMs }),
  );

  // F11: mock-канал публикации — REST подтверждён сервером, «не подтверждена» нет.
  await expect(page.getByTestId('courier-location-unconfirmed')).toHaveCount(0);
  await expect(page.getByTestId('courier-location-error')).toHaveCount(0);

  // Цепочка mct-1: assigned → picked_up → delivering → delivered (три шага).
  await clickUntil(page, 'courier-status-mct-1', (timeoutMs) =>
    expect(page.getByTestId('courier-status-mct-1')).toContainText('В пути', { timeout: timeoutMs }),
  );
  await clickUntil(page, 'courier-status-mct-1', (timeoutMs) =>
    expect(page.getByTestId('courier-status-mct-1')).toContainText('Доставлено', { timeout: timeoutMs }),
  );
  await clickUntil(page, 'courier-status-mct-1', (timeoutMs) =>
    expect(page.getByTestId('courier-status-mct-1')).toHaveCount(0, { timeout: timeoutMs }),
  );

  // Завершённая доставка: кнопка disabled, watch остановлен.
  await expect(page.getByTestId('courier-location-toggle')).toBeDisabled();
  // Ждём окно троттла (5 с): если watch был активен, публикация упала бы в 409.
  await page.waitForTimeout(6_500);
  await expect(page.getByTestId('courier-location-error')).toHaveCount(0);
  // Предупреждение о трекинге видно.
  await expect(page.getByTestId('courier-location-note')).toBeVisible();
});