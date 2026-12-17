import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * Аутентификация клиентов витрины (mock-режим):
 * регистрация паролем (email+телефон — связка аккаунта), вход по email/телефону,
 * восстановление пароля (mock отдаёт токен прямо на странице forgot-password).
 * Mock-клиенты живут в sessionStorage вкладки — переживают навигацию,
 * поэтому регистрация и последующий вход делаются в одном тесте.
 */
const PASSWORD = 'password123';

async function registerCustomer(page: import('@playwright/test').Page, name: string, phone: string, email: string): Promise<void> {
  await gotoReady(page, '/client/register');
  await expect(page.getByTestId('customer-register-name')).toBeVisible();
  await submitWithRetry(
    page,
    'customer-register-submit',
    (timeoutMs) => page.waitForURL(/\/client\/menu/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('customer-register-name').fill(name);
        await page.getByTestId('customer-register-email').fill(email);
        await page.getByTestId('customer-register-phone').fill(phone);
        await page.getByTestId('customer-register-password').fill(PASSWORD);
      },
    },
  );
}

test('гость регистрируется как клиент и попадает в меню', async ({ page }) => {
  await registerCustomer(page, 'Иван', '+7 900 1234567', 'ivan@example.local');

  // Сессия на месте: профиль показывает имя и роль клиента.
  await gotoReady(page, '/client/profile');
  await expect(page.locator('body')).toContainText('Иван');
  await expect(page.locator('body')).toContainText('client');

  // Выход из аккаунта: сессия гасится, пользователь возвращается в меню гостем.
  // Клик с повтором: в dev обработчик @click прикрепляется только после
  // гидрации Suspense-ветки, клик до этого момента не делает ничего — та же
  // гонка, от которой защищён submitWithRetry в helpers.ts.
  const deadline = Date.now() + 15_000;
  for (;;) {
    await page.getByTestId('profile-logout').click();
    try {
      await page.waitForURL(/\/client\/menu/, { timeout: 2_500 });
      break;
    } catch {
      if (Date.now() >= deadline) {
        throw new Error('logout: редирект на /client/menu не произошёл за 15s');
      }
    }
  }
  await expect(page.getByTestId('header-login')).toBeVisible();
});

test('вход по телефону зарегистрированного клиента', async ({ page }) => {
  await registerCustomer(page, 'Мария', '+7 900 7654321', 'mariya@example.local');

  // Сброс сессии (cookie), данные мок-аккаунта остаются в sessionStorage вкладки.
  await page.context().clearCookies();
  await gotoReady(page, '/client/login');
  await expect(page.getByTestId('customer-login-form')).toBeVisible();

  await submitWithRetry(
    page,
    'customer-login-submit',
    (timeoutMs) => page.waitForURL(/\/client\/menu/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('customer-login-identifier').fill('+7 900 7654321');
        await page.getByTestId('customer-login-password').fill(PASSWORD);
      },
    },
  );
});

test('восстановление пароля: запрос → токен → новый пароль → вход', async ({ page }) => {
  const email = `reset-${Date.now()}@example.local`;
  const newPassword = 'newsecret1';
  await registerCustomer(page, 'Оля Сброс', '+7 900 5553535', email);

  // Forgot: запрос ссылки по email — mock показывает токен на странице.
  await gotoReady(page, '/client/forgot-password');
  await submitWithRetry(
    page,
    'forgot-password-submit',
    (timeoutMs) => page.getByTestId('forgot-password-success').waitFor({ state: 'visible', timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('forgot-password-identifier').fill(email);
      },
    },
  );
  await expect(page.getByTestId('forgot-password-token-link')).toBeVisible();

  // Переход по ссылке сброса (mock-токен в query).
  await page.getByTestId('forgot-password-token-link').click();
  await page.waitForURL(/\/client\/reset-password\?token=/, { timeout: 10_000 });

  // Новый пароль + подтверждение → редирект на вход.
  await submitWithRetry(
    page,
    'reset-password-submit',
    (timeoutMs) => page.waitForURL(/\/client\/login/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('reset-password-new').fill(newPassword);
        await page.getByTestId('reset-password-confirm').fill(newPassword);
      },
    },
  );

  // Вход с новым паролем (mock сверяет пароль с паролем из регистрации/сброса).
  await submitWithRetry(
    page,
    'customer-login-submit',
    (timeoutMs) => page.waitForURL(/\/client\/menu/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('customer-login-identifier').fill(email);
        await page.getByTestId('customer-login-password').fill(newPassword);
      },
    },
  );
});