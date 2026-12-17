import { expect, test } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * O1: аватар в профиле клиента — просмотр (фоллбэк по инициалам) + загрузка
 * файла в режиме редактирования (mock-паритет backend POST /auth/avatar:
 * 415 FILE_TYPE_INVALID — вне jpeg/png/webp, 413 FILE_TOO_LARGE — >5 МБ).
 * Mock-аватар (data URL) живёт в cookie-сессии и реестре mock-avatars
 * (sessionStorage) — переживает reload.
 */
const PASSWORD = 'password123';

type Page = import('@playwright/test').Page;

/** 1×1 пиксель PNG (тот же, что в backend e2e avatar-upload). */
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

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
 * Suspense-ветки (как clickUntilGone в profile-edit.spec).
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

/**
 * setInputFiles с повтором: @change-обработчик прикрепляется только после
 * гидрации (см. helpers.submitWithRetry) — до этого события теряются.
 */
async function setAvatarWithRetry(
  page: Page,
  file: { name: string; mimeType: string; buffer: Buffer },
  check: (attemptWaitMs: number) => Promise<unknown>,
): Promise<void> {
  const maxWaitMs = 20_000;
  const attemptWaitMs = 1_500;
  const deadline = Date.now() + maxWaitMs;
  for (;;) {
    await page.getByTestId('profile-avatar-input').setInputFiles(file);
    try {
      await check(attemptWaitMs);
      return;
    } catch {
      if (Date.now() >= deadline) {
        throw new Error(`setAvatarWithRetry: результат не достигнут за ${maxWaitMs}ms`);
      }
    }
  }
}

test('без аватара — фоллбэк по инициалам', async ({ page }) => {
  await registerCustomer(page, 'Аня', '+7 900 3334401', 'anya-avatar@example.local');

  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('profile-avatar-fallback')).toBeVisible();
  await expect(page.getByTestId('profile-avatar-fallback')).toHaveText('А');
  await expect(page.getByTestId('profile-avatar')).toHaveCount(0);
});

test('png в режиме редактирования — аватар появляется и переживает reload', async ({ page }) => {
  await registerCustomer(page, 'Борис', '+7 900 4445502', 'boris-avatar@example.local');

  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('profile-avatar-fallback')).toBeVisible();

  await clickUntilGone(page, 'profile-edit');
  await setAvatarWithRetry(
    page,
    { name: 'avatar.png', mimeType: 'image/png', buffer: TINY_PNG },
    (timeoutMs) => expect(page.getByTestId('profile-avatar-edit-preview')).toBeVisible({ timeout: timeoutMs }),
  );

  // Выход из редактирования: просмотр показывает загруженный img.
  await clickUntilGone(page, 'profile-cancel');
  await expect(page.getByTestId('profile-avatar')).toBeVisible();

  // Персистентность: reload → cookie-сессия несёт avatarUrl (data URL мал).
  await gotoReady(page, '/client/profile');
  await expect(page.getByTestId('profile-avatar')).toBeVisible();
});

test('формат вне whitelist → ошибка под полем (паритет 415)', async ({ page }) => {
  await registerCustomer(page, 'Вера', '+7 900 5556603', 'vera-avatar@example.local');

  await gotoReady(page, '/client/profile');
  await clickUntilGone(page, 'profile-edit');

  await setAvatarWithRetry(
    page,
    { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('не картинка') },
    (timeoutMs) =>
      expect(page.getByTestId('profile-avatar-error')).toHaveText('Допустимы только JPEG, PNG или WebP', {
        timeout: timeoutMs,
      }),
  );

  // Аватар не загружен: превью-картинки нет.
  await expect(page.getByTestId('profile-avatar-edit-preview')).toHaveCount(0);
});

test('файл >5 МБ → ошибка размера (паритет 413)', async ({ page }) => {
  await registerCustomer(page, 'Глеб', '+7 900 6667704', 'gleb-avatar@example.local');

  await gotoReady(page, '/client/profile');
  await clickUntilGone(page, 'profile-edit');

  const big = Buffer.alloc(5 * 1024 * 1024 + 1);
  await setAvatarWithRetry(
    page,
    { name: 'big.png', mimeType: 'image/png', buffer: big },
    (timeoutMs) => expect(page.getByTestId('profile-avatar-error')).toHaveText('Файл больше 5 МБ', { timeout: timeoutMs }),
  );

  await expect(page.getByTestId('profile-avatar-edit-preview')).toHaveCount(0);
});
