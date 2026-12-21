import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

/**
 * F-SA4: /platform/users в mock-режиме (B-SA1-паритет) — список и фильтры,
 * смена роли, де-/реактивация (409-инварианты), создание владельца
 * и кросс-тенантный инвайт персонала.
 */

async function loginAsPlatformAdmin(page: Page): Promise<void> {
  await gotoReady(page, '/platform/login');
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
  await expect(page.getByTestId('platform-nav-users')).toBeVisible();
}

/** Клик с повтором — защита от гонки гидрации при открытии модалок/действий. */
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

async function openUsersPage(page: Page): Promise<void> {
  await loginAsPlatformAdmin(page);
  await gotoReady(page, '/platform/users');
  await expect(page.getByTestId('platform-user-table')).toBeVisible();
}

test('список пользователей и поиск по email', async ({ page }) => {
  await openUsersPage(page);
  await expect(page.getByTestId('platform-user-table')).toContainText('owner@example.local');

  await page.getByTestId('platform-users-search').fill('boss@costroma');
  await clickUntil(
    page,
    'platform-users-search-submit',
    (timeoutMs) =>
      expect(page.getByTestId('platform-user-table')).not.toContainText('owner@example.local', { timeout: timeoutMs }),
  );
  await expect(page.getByTestId('platform-user-table')).toContainText('boss@costroma.local');
});

test('фильтр по роли оставляет только выбранную роль', async ({ page }) => {
  await openUsersPage(page);

  await page.getByTestId('platform-users-filter-role').selectOption('TENANT_OWNER');
  await clickUntil(
    page,
    'platform-users-filter-role',
    (timeoutMs) => expect(page.getByTestId('platform-user-table')).not.toContainText('manager@example.local', { timeout: timeoutMs }),
  );
  await expect(page.getByTestId('platform-user-table')).toContainText('owner@example.local');
  await expect(page.getByTestId('platform-user-table')).toContainText('boss@costroma.local');
});

test('смена роли: менеджер становится сотрудником', async ({ page }) => {
  await openUsersPage(page);
  await page.getByTestId('platform-users-search').fill('manager@example.local');
  await clickUntil(
    page,
    'platform-users-search-submit',
    (timeoutMs) => expect(page.getByTestId('platform-user-table')).toContainText('manager@example.local', { timeout: timeoutMs }),
  );

  await expect(page.getByTestId('platform-user-role-usr-manager-demo')).toBeVisible();
  await page.getByTestId('platform-user-role-usr-manager-demo').selectOption('STAFF');

  // Мутация + перечитывание списка: бейдж роли строки становится «Сотрудник».
  // (В опциях select слово «Менеджер» остаётся — проверяем именно бейдж строки.)
  await expect(page.getByTestId('platform-user-badge-usr-manager-demo')).toHaveText('Сотрудник', {
    timeout: 5_000,
  });
});

test('деактивация через ConfirmDelete меняет статус', async ({ page }) => {
  await openUsersPage(page);
  await page.getByTestId('platform-users-search').fill('staff@example.local');
  await clickUntil(
    page,
    'platform-users-search-submit',
    (timeoutMs) => expect(page.getByTestId('platform-user-table')).toContainText('staff@example.local', { timeout: timeoutMs }),
  );

  await clickUntil(page, 'platform-user-toggle-usr-staff-demo', (timeoutMs) =>
    expect(page.getByTestId('confirm-delete')).toBeVisible({ timeout: timeoutMs }),
  );
  await page.getByTestId('confirm-delete').click();

  await clickUntil(page, 'platform-user-toggle-usr-staff-demo', (timeoutMs) =>
    expect(page.getByTestId('platform-user-table')).toContainText('Деактивирован', { timeout: timeoutMs }),
  );
  // Кнопка переключается на реактивацию.
  await expect(page.getByTestId('platform-user-toggle-usr-staff-demo')).toContainText('Реактивировать');
});

test('деактивация себя → 409-баннер', async ({ page }) => {
  await openUsersPage(page);

  await clickUntil(page, 'platform-user-toggle-usr-admin', (timeoutMs) =>
    expect(page.getByTestId('confirm-delete')).toBeVisible({ timeout: timeoutMs }),
  );
  await page.getByTestId('confirm-delete').click();

  await expect(page.getByTestId('platform-users-error')).toContainText('Нельзя деактивировать себя');
});

test('создание владельца для точки без владельца: временный пароль', async ({ page }) => {
  await loginAsPlatformAdmin(page);

  // Предусловие: тенант без владельца создаётся на /platform/tenants (F-SA1).
  await clickUntil(page, 'tenant-create-open', (timeoutMs) =>
    expect(page.getByTestId('tenant-create-form')).toBeVisible({ timeout: timeoutMs }),
  );
  await submitWithRetry(
    page,
    'tenant-create-submit',
    (timeoutMs) => expect(page.getByTestId('tenant-create-success')).toBeVisible({ timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('tenant-create-name').fill('E2E Пользователи');
        await page.getByTestId('tenant-create-slug').fill('e2e-users-owner-shop');
      },
    },
  );
  await page.getByTestId('tenant-create-done').click();

  // Переход по сайдбару (SPA-навигация): goto перезагрузит страницу и in-memory mock сбросится — новый тенант пропадёт.
  await page.getByTestId('platform-nav-users').click();
  await expect(page.getByTestId('platform-user-table')).toBeVisible();

  await clickUntil(page, 'platform-owner-open', (timeoutMs) =>
    expect(page.getByTestId('platform-owner-form')).toBeVisible({ timeout: timeoutMs }),
  );
  await submitWithRetry(
    page,
    'platform-owner-submit',
    (timeoutMs) => expect(page.getByTestId('platform-owner-temporary-password')).toBeVisible({ timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('platform-owner-tenant').selectOption({ label: 'E2E Пользователи' });
        await page.getByTestId('platform-owner-name').fill('E2E Владелец');
        await page.getByTestId('platform-owner-email').fill('e2e-owner@users.local');
      },
    },
  );

  await expect(page.getByTestId('platform-owner-temporary-password')).toContainText('tmp-');
  await expect(page.getByTestId('platform-owner-success')).toContainText('E2E Пользователи');
});

test('кросс-тенантный инвайт персонала: код показан', async ({ page }) => {
  await openUsersPage(page);

  await clickUntil(page, 'platform-invite-open', (timeoutMs) =>
    expect(page.getByTestId('platform-invite-form')).toBeVisible({ timeout: timeoutMs }),
  );
  await submitWithRetry(
    page,
    'platform-invite-submit',
    (timeoutMs) => expect(page.getByTestId('platform-invite-code')).toBeVisible({ timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('platform-invite-tenant').selectOption({ label: 'Демо Шаурма' });
        await page.getByTestId('platform-invite-role').selectOption('STAFF');
        await page.getByTestId('platform-invite-email').fill('e2e-invite@shop.local');
      },
    },
  );

  await expect(page.getByTestId('platform-invite-code')).toContainText('mock-invite-');
});

test('инвайт-владелец с занятым email → 409-баннер', async ({ page }) => {
  await openUsersPage(page);

  await clickUntil(page, 'platform-owner-open', (timeoutMs) =>
    expect(page.getByTestId('platform-owner-form')).toBeVisible({ timeout: timeoutMs }),
  );
  await submitWithRetry(
    page,
    'platform-owner-submit',
    (timeoutMs) => expect(page.getByTestId('platform-users-error')).toContainText('Email уже зарегистрирован', { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('platform-owner-tenant').selectOption({ label: 'Демо Шаурма' });
        await page.getByTestId('platform-owner-name').fill('Дубликат');
        await page.getByTestId('platform-owner-email').fill('owner@example.local');
      },
    },
  );
});

test('инвайт без контакта → клиент-валидация', async ({ page }) => {
  await openUsersPage(page);

  await clickUntil(page, 'platform-invite-open', (timeoutMs) =>
    expect(page.getByTestId('platform-invite-form')).toBeVisible({ timeout: timeoutMs }),
  );
  await submitWithRetry(
    page,
    'platform-invite-submit',
    (timeoutMs) => expect(page.getByTestId('platform-invite-form-error')).toContainText('Нужен email или телефон', { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('platform-invite-tenant').selectOption({ label: 'Демо Шаурма' });
      },
    },
  );
  // Запрос не ушёл — success-состояния нет.
  await expect(page.getByTestId('platform-invite-success')).toHaveCount(0);
});