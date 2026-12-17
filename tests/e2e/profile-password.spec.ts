import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';
import type { AuthUser } from '../../app/types/domains/auth';

/**
 * O2: секция «Безопасность» профиля — смена пароля парольным аккаунтом и
 * установка пароля passwordless-гостем (mock-паритет backend O2).
 * mock-клиенты живут в sessionStorage, сессия — в cookie (переживает reload);
 * гость сеится cookie напрямую (UI-регистрация всегда задаёт пароль).
 */
const PASSWORD = 'password123';
const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

type Page = import('@playwright/test').Page;

async function registerCustomer(page: Page, name: string, phone: string, email: string): Promise<void> {
  await gotoReady(page, '/client/register');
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

/** Заполнение формы безопасности (второй пароль — только для парольного аккаунта). */
async function fillPassword(page: Page, current: string, next: string): Promise<void> {
  if (await page.getByTestId('password-current').count()) {
    await page.getByTestId('password-current').fill(current);
  }
  await page.getByTestId('password-new').fill(next);
}

test('парольный аккаунт: неверный текущий → ошибка, верный → пароль изменён', async ({ page }) => {
  await registerCustomer(page, 'Пётр', '+7 900 8889901', 'petr-pass@example.local');
  await gotoReady(page, '/client/profile');

  await expect(page.getByTestId('profile-security')).toBeVisible();
  await expect(page.getByTestId('password-current')).toBeVisible();
  await expect(page.getByTestId('password-submit')).toHaveText('Сменить пароль');

  // Неверный текущий → 401 → ошибка под полем (маппинг ApiError).
  await submitWithRetry(
    page,
    'password-submit',
    (timeoutMs) =>
      expect(page.getByTestId('password-current').locator('..').getByText('Неверный текущий пароль')).toBeVisible({
        timeout: timeoutMs,
      }),
    {
      fill: async () => fillPassword(page, 'WrongPassword!', 'NewSecret123!'),
      attemptWaitMs: 1_500,
    },
  );

  // Верный текущий → успех: форма очищается, ошибки нет.
  await submitWithRetry(
    page,
    'password-submit',
    (timeoutMs) => expect(page.getByTestId('password-current')).toHaveValue('', { timeout: timeoutMs }),
    {
      fill: async () => fillPassword(page, PASSWORD, 'NewSecret123!'),
      attemptWaitMs: 1_500,
    },
  );
  await expect(page.getByTestId('password-error')).toHaveCount(0);

  // Режим смены сохраняется (hasPassword=true) и после reload.
  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('password-current')).toBeVisible();
  await expect(page.getByTestId('password-submit')).toHaveText('Сменить пароль');
});

test('гость: короткий пароль → inline, валидный → пароль установлен и hasPassword переключился', async ({ page }) => {
  const guest: AuthUser = {
    id: 'usr-cli-guest-pass',
    name: 'Гость Безопасность',
    email: '',
    phone: '+79009991122',
    role: 'client',
    tenantSlug: 'demo-shaurma',
    hasPassword: false,
    avatarUrl: null,
    createdAt: new Date().toISOString(),
  };
  await page.context().addCookies([
    {
      name: 'sp_refresh',
      value: encodeURIComponent(JSON.stringify({ refreshToken: 'mock-refresh-guest-pass', user: guest })),
      url: BASE_URL,
    },
  ]);

  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('password-submit')).toHaveText('Установить пароль');
  await expect(page.getByTestId('password-current')).toHaveCount(0);

  // Клиентская валидация min 8 — без запроса к API.
  await submitWithRetry(
    page,
    'password-submit',
    (timeoutMs) =>
      expect(page.getByTestId('password-new')).toHaveAttribute('aria-invalid', 'true', { timeout: timeoutMs }),
    {
      fill: async () => page.getByTestId('password-new').fill('short'),
      attemptWaitMs: 1_500,
    },
  );

  // Установка пароля → форма переключается в режим смены.
  await submitWithRetry(
    page,
    'password-submit',
    (timeoutMs) => expect(page.getByTestId('password-submit')).toHaveText('Сменить пароль', { timeout: timeoutMs }),
    {
      fill: async () => page.getByTestId('password-new').fill('NewSecret123!'),
      attemptWaitMs: 1_500,
    },
  );
  await expect(page.getByTestId('password-current')).toBeVisible();
  await expect(page.getByTestId('password-error')).toHaveCount(0);

  // Апгрейд переживает reload (hasPassword в cookie-сессии).
  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('password-current')).toBeVisible();
  await expect(page.getByTestId('password-submit')).toHaveText('Сменить пароль');
});
