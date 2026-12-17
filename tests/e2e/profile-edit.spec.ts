import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';
import type { AuthUser } from '../../app/types/domains/auth';

/**
 * B5: профиль клиента — просмотр + редактирование (mock-режим).
 * Паритет с backend PATCH /auth/me (B1/B3): гейт currentPassword у аккаунта
 * С паролем, глобальная уникальность email/phone (409 details.field),
 * гость без пароля меняет телефон свободно.
 * Mock-клиенты живут в sessionStorage вкладки; сессия — в cookie (переживает
 * reload). Гостевая сессия (hasPassword=false) сеится cookie напрямую —
 * UI-регистрация всегда задаёт пароль.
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

/**
 * Клик с повтором до исчезновения элемента — защита от гонки гидрации
 * Suspense-ветки (обработчик @click прикрепляется не сразу; см. helpers).
 */
async function clickUntilGone(page: Page, testId: string): Promise<void> {
  const deadline = Date.now() + 15_000;
  for (;;) {
    await page.getByTestId(testId).click();
    try {
      await page.getByTestId(testId).waitFor({ state: 'detached', timeout: 2_500 });
      return;
    } catch {
      if (Date.now() >= deadline) throw new Error(`clickUntilGone: ${testId} не исчез за 15s`);
    }
  }
}

/** Инлайн-ошибка под полем (AppInput рендерит error-текст внутри label). */
function fieldError(page: Page, testId: string, text: string) {
  return page.locator(`[data-testid="${testId}"]`).getByText(text);
}

test('смена имени: сохраняется и переживает reload', async ({ page }) => {
  await registerCustomer(page, 'Иван', '+7 900 1234501', 'rename@example.local');

  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('profile-view-name')).toHaveText('Иван');
  await expect(page.getByTestId('profile-view-phone')).toHaveText('+79001234501');
  await expect(page.getByTestId('profile-view-email')).toHaveText('rename@example.local');

  await clickUntilGone(page, 'profile-edit');
  await submitWithRetry(
    page,
    'profile-save',
    (timeoutMs) => expect(page.getByTestId('profile-view-name')).toHaveText('Иван П.', { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('profile-name').fill('Иван П.');
      },
      attemptWaitMs: 1_500,
    },
  );

  // Персистентность: reload → cookie-сессия несёт обновлённого user.
  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('profile-view-name')).toHaveText('Иван П.');
  await expect(page.getByTestId('profile-view-email')).toHaveText('rename@example.local');
});

test('гость без пароля меняет телефон (поле пароля не показывается)', async ({ page }) => {
  // Сеем cookie-сессию passwordless-гостя: UI-регистрация всегда с паролем.
  const guest: AuthUser = {
    id: 'usr-cli-guest',
    name: 'Гость Профиль',
    email: '',
    phone: '+79001112233',
    role: 'client',
    tenantSlug: 'demo-shaurma',
    hasPassword: false,
    avatarUrl: null,
    createdAt: new Date().toISOString(),
  };
  await page.context().addCookies([
    {
      name: 'sp_refresh',
      value: encodeURIComponent(JSON.stringify({ refreshToken: 'mock-refresh-guest-1', user: guest })),
      url: BASE_URL,
    },
  ]);

  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('profile-view-phone')).toHaveText('+79001112233');

  await clickUntilGone(page, 'profile-edit');
  await expect(page.getByTestId('profile-current-password')).toHaveCount(0);

  await submitWithRetry(
    page,
    'profile-save',
    (timeoutMs) => expect(page.getByTestId('profile-view-phone')).toHaveText('+79005550011', { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('profile-phone').fill('+7 900 555-00-11');
      },
      attemptWaitMs: 1_500,
    },
  );

  // Гейт не сработал (hasPassword=false): поле пароля так и не появилось.
  await expect(page.getByTestId('profile-current-password')).toHaveCount(0);
  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('profile-view-phone')).toHaveText('+79005550011');
});

test('аккаунт С паролем: смена email без пароля — ошибка, с паролем — успех', async ({ page }) => {
  await registerCustomer(page, 'Мария', '+7 900 7654302', 'mariya@example.local');

  await gotoReady(page, '/client/profile');
  await clickUntilGone(page, 'profile-edit');

  // Меняем email → поле «Текущий пароль» появляется (гейт backend B1).
  await page.getByTestId('profile-email').fill('mariya-new@example.local');
  await expect(page.getByTestId('profile-current-password')).toBeVisible();

  // Сохранение без пароля: клиентская валидация зеркалит гейт (backend отдал бы 401).
  await submitWithRetry(
    page,
    'profile-save',
    (timeoutMs) => fieldError(page, 'profile-current-password', 'Укажите текущий пароль').waitFor({ state: 'visible', timeout: timeoutMs }),
    { fill: async () => page.getByTestId('profile-email').fill('mariya-new@example.local'), attemptWaitMs: 1_000 },
  );

  // С паролем (mock принимает любой непустой) — успех.
  await submitWithRetry(
    page,
    'profile-save',
    (timeoutMs) => expect(page.getByTestId('profile-view-email')).toHaveText('mariya-new@example.local', { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('profile-email').fill('mariya-new@example.local');
        await page.getByTestId('profile-current-password').fill(PASSWORD);
      },
      attemptWaitMs: 1_500,
    },
  );

  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('profile-view-email')).toHaveText('mariya-new@example.local');
});

test('занятый email → inline-ошибка под полем (409 details.field)', async ({ page }) => {
  // Занимаем email второго зарегистрированного клиента (mock-clients в sessionStorage).
  await registerCustomer(page, 'Занято', '+7 900 2223344', 'occupied@example.local');
  await page.context().clearCookies();

  // Свободный аккаунт для правки (клиент «Занято» остаётся в реестре).
  await registerCustomer(page, 'Свободный', '+7 900 1110022', 'free@example.local');

  await gotoReady(page, '/client/profile');
  await clickUntilGone(page, 'profile-edit');

  await submitWithRetry(
    page,
    'profile-save',
    (timeoutMs) => fieldError(page, 'profile-email', 'Email уже занят').waitFor({ state: 'visible', timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('profile-email').fill('occupied@example.local');
        await page.getByTestId('profile-current-password').fill(PASSWORD);
      },
      attemptWaitMs: 1_500,
    },
  );

  // Сессия не мутирует: просмотр показывает старый email.
  await clickUntilGone(page, 'profile-cancel');
  await expect(page.getByTestId('profile-view-email')).toHaveText('free@example.local');
});

test('отмена не сохраняет изменения', async ({ page }) => {
  await registerCustomer(page, 'Оля', '+7 900 5553503', 'olya@example.local');

  await gotoReady(page, '/client/profile');
  await clickUntilGone(page, 'profile-edit');
  await page.getByTestId('profile-name').fill('Оля Изменённая');
  await clickUntilGone(page, 'profile-cancel');

  await expect(page.getByTestId('profile-view-name')).toHaveText('Оля');
  // После reload — без мутаций.
  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('profile-view-name')).toHaveText('Оля');
});
