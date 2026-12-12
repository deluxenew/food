import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

export default defineConfig({
  testDir: 'tests/e2e',
  // 60s: в dev-режиме первый запрос к route компилируется лениво; под нагрузкой
  // (docker + backend + несколько chromium-воркеров) 30s не всегда хватает.
  timeout: 60_000,
  // Ассерты (toBeVisible и т.п.) по умолчанию ждут 5s; под параллельной
  // нагрузкой редирект+ленивая компиляция route иногда дольше. Поднимаем до 15s.
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      NUXT_PUBLIC_ENABLE_MOCKS: 'true',
      NUXT_PUBLIC_DEFAULT_TENANT_SLUG: 'demo-shaurma',
    },
  },
});