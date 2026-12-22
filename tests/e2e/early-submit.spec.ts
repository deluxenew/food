import { expect, test } from '@playwright/test';
import { submitWithRetry, waitForApp } from './helpers';

/**
 * P1-5: формы не отправляются нативно до гидрации. Кнопка submit рендерится
 * disabled (SSR), поэтому ранний клик/Enter не вызывает нативный submit —
 * страница не перезагружается, введённые данные не теряются.
 * Демонстрация на /admin/login: mock owner принимает пароль от 8 символов (S16).
 */
test('немедленный клик по submit до гидрации не перезагружает страницу', async ({ page }) => {
  await page.goto('/admin/login');

  // Клик сразу после goto, без ожидания гидрации (force — клик по disabled
  // не вызывает событий; важно, что НЕ происходит нативной отправки формы).
  await page.getByTestId('login-submit').click({ force: true }).catch(() => {});

  await waitForApp(page);

  // Нативный submit сделал бы GET с query-параметрами и перезагрузку —
  // URL должен остаться чистым.
  expect(new URL(page.url()).search).toBe('');
  expect(page.url()).toContain('/admin/login');

  // Данные целы: заполняем и отправляем обычным способом.
  // submitWithRetry — защита от гонки гидрации под нагрузкой полного прогона.
  await submitWithRetry(
    page,
    'login-submit',
    (attemptWaitMs) => page.waitForURL(/\/admin$/, { timeout: attemptWaitMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('owner@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );
});

test('Enter в поле до гидрации не отправляет форму нативно', async ({ page }) => {
  await page.goto('/admin/login');

  // Немедленно заполняем и жмём Enter до гидрации.
  await page.getByTestId('login-email').fill('owner@example.local', { force: true }).catch(() => {});
  await page.getByTestId('login-password').press('Enter', { force: true }).catch(() => {});

  await waitForApp(page);

  expect(new URL(page.url()).search).toBe('');
  expect(page.url()).toContain('/admin/login');
});

test('SSR отдаёт submit-кнопку disabled', async ({ page }) => {
  // SSR-разметка рендерит кнопку disabled (hydrated=false на сервере) —
  // нативная отправка заблокирована браузером до гидрации.
  const response = await page.goto('/admin/login');
  const html = (await response?.text()) ?? '';
  const buttonMatch = html.match(/<button[^>]*data-testid="login-submit"[^>]*>/);
  expect(buttonMatch).not.toBeNull();
  expect(buttonMatch![0]).toContain('disabled');
});