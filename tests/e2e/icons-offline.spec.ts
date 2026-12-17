import { expect, test } from '@playwright/test';
import { gotoReady } from './helpers';

/**
 * A4: иконки рендерятся из локального офлайн-subset (app/plugins/icons.ts +
 * app/assets/icons/*.json). Приложение не должно обращаться к Iconify API —
 * любой запрос на хост iconify.design считается провалом офлайна.
 */
test('страница меню не обращается к Iconify API (офлайн-subset)', async ({ page }) => {
  let iconifyRequests = 0;
  await page.route('**iconify.design/**', (route) => {
    iconifyRequests += 1;
    return route.abort();
  });

  await gotoReady(page, '/client/menu?tenant=demo-shaurma');
  // Дадим гидрации время на возможный «догоняющий» запрос иконок.
  await page.waitForTimeout(500);

  expect(iconifyRequests, 'обнаружены запросы к Iconify API').toBe(0);
});