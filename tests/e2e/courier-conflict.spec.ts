import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * F7 (C3): accept задания, уже занятого другим курьером, больше не молчит —
 * ошибка «Задание уже занято» видна в ленте и дублируется тостом, лента
 * перезагружается (занятое задание исчезает из моей ленты).
 * Гонку моделируем через sessionStorage mock-репозитория: задание помечается
 * занятым до клика (лента и клик — в одном табе, гонка двух курьеров).
 */
test('занятое задание: ошибка видна, лента обновляется', async ({ page }) => {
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

  await expect(page.getByTestId('courier-card-mct-3')).toBeVisible();

  // Задание занято другим курьером (гонка между курьерами).
  await page.evaluate(() => {
    const raw = sessionStorage.getItem('mock-courier-tasks');
    if (!raw) return;
    const tasks = JSON.parse(raw) as { deliveryId: string; courierId: string | null }[];
    const task = tasks.find((entry) => entry.deliveryId === 'mct-3');
    if (task) task.courierId = 'usr-other';
    sessionStorage.setItem('mock-courier-tasks', JSON.stringify(tasks));
  });

  // Клик с повтором до появления ошибки (гонка гидрации, как в courier-flow).
  const deadline = Date.now() + 20_000;
  for (;;) {
    await page.getByTestId('courier-accept-mct-3').click({ timeout: 2_000 }).catch(() => undefined);
    const errorText = await page.getByTestId('courier-error').textContent().catch(() => null);
    if (errorText?.includes('Задание уже занято')) break;
    if (Date.now() >= deadline) throw new Error('ошибка «Задание уже занято» не появилась за 20s');
  }

  // Лента перезагружена: занятое задание больше не наше.
  await expect(page.getByTestId('courier-card-mct-3')).toHaveCount(0);
  // Тост дублирует ошибку (AppToast в app.vue).
  await expect(page.getByRole('status').filter({ hasText: 'Задание уже занято' })).toBeVisible();
});