import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

async function loginAsPlatformAdmin(page: Page): Promise<void> {
  await gotoReady(page, '/platform/login');
  // submitWithRetry защищает от нативной отправки до гидрации (см. helpers).
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/platform\/tenants$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('admin@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );
  await expect(page.getByTestId('tenant-table')).toBeVisible();
}

/** Клик с повтором — защита от гонки гидрации при открытии модалки. */
async function clickUntil(page: Page, testId: string, appears: (timeoutMs: number) => Promise<unknown>): Promise<void> {
  const deadline = Date.now() + 15_000;
  for (;;) {
    await page.getByTestId(testId).click({ timeout: 2_500 }).catch(() => undefined);
    try {
      await appears(2_500);
      return;
    } catch {
      if (Date.now() >= deadline) {
        throw new Error(`clickUntil: результат не достигнут за 15s (click=${testId})`);
      }
    }
  }
}

async function openCreateModal(page: Page): Promise<void> {
  await clickUntil(page, 'tenant-create-open', (timeoutMs) =>
    expect(page.getByTestId('tenant-create-form')).toBeVisible({ timeout: timeoutMs }),
  );
}

test('создание тенанта без владельца: success-состояние и новый tenant в таблице', async ({ page }) => {
  await loginAsPlatformAdmin(page);
  await openCreateModal(page);

  await submitWithRetry(
    page,
    'tenant-create-submit',
    (timeoutMs) => expect(page.getByTestId('tenant-create-success')).toBeVisible({ timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('tenant-create-name').fill('E2E Шаурма');
        await page.getByTestId('tenant-create-slug').fill('e2e-create-shawarma');
        await page.getByTestId('tenant-create-plan').selectOption('BUSINESS');
      },
    },
  );

  await expect(page.getByTestId('tenant-create-success')).toContainText('e2e-create-shawarma');
  // Без ownerEmail владелец не создаётся → временного пароля нет.
  await expect(page.getByTestId('tenant-create-temporary-password')).toHaveCount(0);

  await page.getByTestId('tenant-create-done').click();
  await expect(page.getByTestId('tenant-table')).toContainText('e2e-create-shawarma');
});

test('создание тенанта с владельцем: временный пароль показан', async ({ page }) => {
  await loginAsPlatformAdmin(page);
  await openCreateModal(page);

  await submitWithRetry(
    page,
    'tenant-create-submit',
    (timeoutMs) => expect(page.getByTestId('tenant-create-temporary-password')).toBeVisible({ timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('tenant-create-name').fill('E2E Гриль');
        await page.getByTestId('tenant-create-slug').fill('e2e-create-grill');
        await page.getByTestId('tenant-create-owner-email').fill('e2e-owner@shop.local');
      },
    },
  );

  await expect(page.getByTestId('tenant-create-temporary-password')).toContainText('tmp-');
});

test('занятый slug → явная ошибка 409-паритета', async ({ page }) => {
  await loginAsPlatformAdmin(page);
  await openCreateModal(page);

  await submitWithRetry(
    page,
    'tenant-create-submit',
    (timeoutMs) => expect(page.getByTestId('platform-tenants-error')).toContainText('уже занят', { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('tenant-create-name').fill('Дубликат');
        await page.getByTestId('tenant-create-slug').fill('demo-shaurma');
      },
    },
  );
});

test('невалидный slug → клиент-валидация без запроса', async ({ page }) => {
  await loginAsPlatformAdmin(page);
  await openCreateModal(page);

  await submitWithRetry(
    page,
    'tenant-create-submit',
    (timeoutMs) => expect(page.getByTestId('tenant-create-form-error')).toBeVisible({ timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('tenant-create-name').fill('Плохой слаг');
        await page.getByTestId('tenant-create-slug').fill('-bad-');
      },
    },
  );

  await expect(page.getByTestId('tenant-create-form-error')).toContainText('Слаг');
  // Модалка осталась открытой, запрос не ушёл — success-состояния нет.
  await expect(page.getByTestId('tenant-create-success')).toHaveCount(0);
});