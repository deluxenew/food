import type { Page } from '@playwright/test';

/**
 * Ожидание завершения гидрации Vue/Nuxt.
 *
 * В dev-режиме модули страницы подгружаются лениво после события `load`,
 * поэтому взаимодействия (fill/click) до гидрации теряются: обработчики
 * v-model и submit ещё не прикреплены. Vue выставляет `__vue_app__` на
 * контейнере сразу после завершения hydrate() внутри mount() — это и есть
 * надёжный сигнал «приложение интерактивно» (dev и production).
 */
export async function waitForApp(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const el = document.querySelector('#__nuxt');
    return !!(el as (HTMLElement & { __vue_app__?: unknown }) | null)?.__vue_app__;
  });
}

/** goto + ожидание гидрации — единая точка входа для навигации в e2e. */
export async function gotoReady(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await waitForApp(page);
}