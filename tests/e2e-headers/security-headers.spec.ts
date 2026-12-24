/**
 * E2E (preview, production-сборка): S10 — security-заголовки.
 * Прогон против `nuxt preview` (playwright.preview.config.ts): заголовки
 * ставятся только в прод-сборке — в dev они сознательно отсутствуют.
 * T1 — CSP: default-src 'self', script-src 'self', frame-ancestors 'none',
 *      base-uri/object-src; iconify в Policy.
 * T2 — nosniff / X-Frame-Options / Referrer-Policy / Permissions-Policy.
 * T3 — страница рендерится без CSP-нарушений в консоли (реального API в
 *      preview нет — сетевые ошибки допустимы, CSP-ошибки нет).
 */
import { expect, test } from '@playwright/test';

test.describe('S10: security-заголовки production-сборки', () => {
  test('T1: CSP присутствует и директивы корректны', async ({ request }) => {
    const res = await request.get('/');
    const csp = res.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("default-src 'self'");
    // 'unsafe-inline' для script — вынужденно (инлайн window.__NUXT__.config от Nuxt SSR);
    // чужие внешние скрипты по-прежнему блокируются ('self' + allowlist).
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain('https://api.iconify.design');
    expect(csp).toContain('*.tile.openstreetmap.org');
    // Файлы backend (логотипы/фото меню) при STORAGE_PROVIDER=yandex_cloud.
    expect(csp).toContain('https://storage.yandexcloud.net');
  });

  test('T2: вспомогательные заголовки', async ({ request }) => {
    const res = await request.get('/');
    const h = res.headers();
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(h['permissions-policy']).toContain('geolocation=(self)');
    expect(h['permissions-policy']).toContain('camera=()');
  });

  test('T3: страница загружается без CSP-нарушений в консоли', async ({ page }) => {
    const cspErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && /content security policy/i.test(msg.text())) {
        cspErrors.push(msg.text());
      }
    });
    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();
    expect(cspErrors, cspErrors.join('\n')).toEqual([]);
  });
});