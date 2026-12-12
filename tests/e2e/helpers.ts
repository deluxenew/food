import type { Page } from '@playwright/test';

/**
 * Ожидание монтирования Vue/Nuxt приложения.
 *
 * `__vue_app__` появляется, когда смонтирован каркас приложения, но контент
 * страницы находится внутри <Suspense> и его обработчики прикрепляются только
 * после загрузки ленивого чанка страницы. Для отправки форм этого сигнала
 * недостаточно — см. `submitWithRetry` ниже.
 */
export async function waitForApp(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const el = document.querySelector('#__nuxt');
    return !!(el as (HTMLElement & { __vue_app__?: unknown }) | null)?.__vue_app__;
  });
}

/** goto + ожидание монтирования — единая точка входа для навигации в e2e. */
export async function gotoReady(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await waitForApp(page);
}

/**
 * Отправка формы с повтором — защита от гонки гидрации в dev-режиме.
 *
 * SSR отдаёт форму сразу, но Vue прикрепляет обработчики только после
 * гидрации Suspense-ветки (загрузка ленивого чанка страницы под параллельной
 * нагрузкой занимает секунды). Клик до этого момента вызывает нативную
 * отправку формы: страница перезагружается, введённые значения теряются.
 * Поэтому перед каждой попыткой заново заполняем поля (если передан `fill`)
 * и проверяем результат через `check`; при неудаче повторяем до дедлайна.
 *
 * @param check — проверка результата (например, `page.waitForURL(...)`);
 *               внутри обязана использовать свой таймаут (получает его аргументом).
 */
export async function submitWithRetry(
  page: Page,
  submitTestId: string,
  check: (attemptWaitMs: number) => Promise<unknown>,
  opts?: {
    /** Заполнить поля формы заново перед каждой попыткой. */
    fill?: () => Promise<unknown>;
    /** Общий дедлайн ожидания, мс (по умолчанию 20s). */
    maxWaitMs?: number;
    /** Таймаут одной проверки результата, мс (по умолчанию 2.5s). */
    attemptWaitMs?: number;
  },
): Promise<void> {
  const maxWaitMs = opts?.maxWaitMs ?? 20_000;
  const attemptWaitMs = opts?.attemptWaitMs ?? 2_500;
  const deadline = Date.now() + maxWaitMs;

  for (;;) {
    if (opts?.fill) await opts.fill();
    await page.getByTestId(submitTestId).click();
    try {
      await check(attemptWaitMs);
      return;
    } catch {
      if (Date.now() >= deadline) {
        throw new Error(
          `submitWithRetry: результат не достигнут за ${maxWaitMs}ms (submit=${submitTestId})`,
        );
      }
    }
  }
}