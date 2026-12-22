import { defineConfig, devices } from '@playwright/test';

/**
 * S10: e2e security-заголовков — против PRODUCTION-сборки (`nuxt preview`).
 * Заголовки ставятся только в прод-сборке (routeRules в nuxt.config.ts),
 * поэтому основной mock-suite (dev-сервер) их не несёт — отдельный прогон.
 * Требует предварительного `npm run build` (гейт: build → test:e2e).
 */
const baseURL = process.env.E2E_PREVIEW_URL ?? 'http://localhost:3100';

export default defineConfig({
  testDir: 'tests/e2e-headers',
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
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
    command: 'npx nuxt preview --port 3100',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      NODE_ENV: 'production',
    },
  },
});