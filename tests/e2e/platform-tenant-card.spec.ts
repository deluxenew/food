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

/** Клик с повтором — защита от гонки гидрации (обработчик Vue позже SSR-рендера). */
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

async function openTenantCard(page: Page): Promise<void> {
  await page
    .getByTestId('tenant-table')
    .locator('tr', { hasText: 'demo-shaurma' })
    .getByRole('link', { name: 'Открыть' })
    .click();
  await expect(page.getByTestId('tenant-status-pending')).toBeVisible();
}

test('карточка: pending offered (disabled) и смена тарифа отражается в карточке (F-SA2)', async ({ page }) => {
  await loginAsPlatformAdmin(page);
  await openTenantCard(page);

  // Backend PATCH /status не принимает PENDING → кнопка присутствует, но disabled.
  await expect(page.getByTestId('tenant-status-pending')).toBeDisabled();

  await clickUntil(page, 'plan-PREMIUM', (timeoutMs) =>
    expect(page.getByText(/Тариф: PREMIUM/).first()).toBeVisible({ timeout: timeoutMs }),
  );
  // Фикс F-SA2: карточка перечитывается и показывает новый тариф.
  await expect(page.getByText(/Тариф: PREMIUM/).first()).toBeVisible();
});

test('карточка: смена статуса видна в бейдже и попадает в аудит (F-SA2)', async ({ page }) => {
  await loginAsPlatformAdmin(page);
  await openTenantCard(page);

  await clickUntil(page, 'tenant-status-suspended', (timeoutMs) =>
    expect(page.getByText('Приостановлен')).toBeVisible({ timeout: timeoutMs }),
  );

  // Аудит-след: запись tenant.suspended в журнале платформы.
  await page.getByTestId('platform-nav-audit').click();
  await expect(page.getByTestId('audit-log-table')).toContainText('tenant.suspended');
  await expect(page.getByTestId('audit-log-table')).toContainText('demo-shaurma');
});