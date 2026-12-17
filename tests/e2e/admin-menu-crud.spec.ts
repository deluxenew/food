import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { gotoReady, submitWithRetry } from './helpers';

async function loginAsTenantStaff(page: Page): Promise<void> {
  await gotoReady(page, '/admin/login');
  // submitWithRetry защищает от нативной отправки до гидрации (см. helpers).
  await submitWithRetry(
    page,
    'login-submit',
    (timeoutMs) => page.waitForURL(/\/admin$/, { timeout: timeoutMs }),
    {
      fill: async () => {
        await page.getByTestId('login-email').fill('owner@example.local');
        await page.getByTestId('login-password').fill('demo-password');
      },
    },
  );
  await expect(page.getByTestId('current-tenant')).toBeVisible();
}

/**
 * Клик с повтором — защита от гонки гидрации при открытии модалок.
 *
 * Кнопки рендерятся на SSR, но обработчик Vue прикрепляется после гидрации:
 * клик до этого момента ничего не делает. Поэтому кликаем до дедлайна и
 * проверяем результат через `appears` (например, появление формы модалки).
 */
async function clickUntil(
  page: Page,
  target: Locator | string,
  appears: (attemptWaitMs: number) => Promise<unknown>,
  opts?: { maxWaitMs?: number; attemptWaitMs?: number },
): Promise<void> {
  const maxWaitMs = opts?.maxWaitMs ?? 15_000;
  const attemptWaitMs = opts?.attemptWaitMs ?? 2_500;
  const locator = typeof target === 'string' ? page.getByTestId(target) : target;
  const deadline = Date.now() + maxWaitMs;

  for (;;) {
    await locator.click({ timeout: attemptWaitMs }).catch(() => undefined);
    try {
      await appears(attemptWaitMs);
      return;
    } catch {
      if (Date.now() >= deadline) {
        throw new Error(`clickUntil: результат не достигнут за ${maxWaitMs}ms (click=${String(target)})`);
      }
    }
  }
}

/** Строка таблицы товаров с указанным названием. */
function productRow(page: Page, name: string): Locator {
  return page.getByTestId('products-table').locator('tr', { hasText: name });
}

/**
 * Клик по кнопке-переключателю до достижения целевого текста.
 *
 * В отличие от clickUntil, не кликает вслепую: состояние меняется асинхронно,
 * и лишний клик переключает обратно (осцилляция). Сначала проверяем текущий
 * текст; если цель уже достигнута — выходим; иначе кликаём и ждём отражения
 * мутации (до settleMs), и только потом решаем, кликать ли снова.
 */
async function toggleUntilState(
  page: Page,
  row: Locator,
  targetText: string,
  opts?: { maxWaitMs?: number; settleMs?: number },
): Promise<void> {
  const maxWaitMs = opts?.maxWaitMs ?? 20_000;
  const settleMs = opts?.settleMs ?? 5_000;
  const toggle = row.getByTestId(/^stop-list-toggle-/);
  const deadline = Date.now() + maxWaitMs;

  for (;;) {
    const text = await toggle.textContent({ timeout: 2_000 }).catch(() => null);
    if (text?.includes(targetText)) return;
    await toggle.click({ timeout: 2_000 }).catch(() => undefined);
    // Ждём отражения мутации; если не отразилась — клик был до гидрации, пробуем ещё раз.
    await expect(toggle).toContainText(targetText, { timeout: settleMs }).catch(() => undefined);
    if (Date.now() >= deadline) {
      throw new Error(`toggleUntilState: «${targetText}» не достигнуто за ${maxWaitMs}ms`);
    }
  }
}

test('полный CRUD меню: категория → товар 250 ₽ → витрина → смена цены → удаление', async ({ page }) => {
  await loginAsTenantStaff(page);

  // 1. Создание категории.
  await gotoReady(page, '/admin/menu/categories');
  await expect(page.getByTestId(/^category-edit-/).first()).toBeVisible({ timeout: 15_000 });
  await clickUntil(page, 'category-create-open', (t) =>
    expect(page.getByTestId('category-form')).toBeVisible({ timeout: t }),
  );
  await page.getByTestId('category-name').fill('E2E Category');
  await page.getByTestId('category-submit').click();
  // Модалка закрыта — создание прошло успешно.
  await expect(page.getByTestId('category-form')).toHaveCount(0);
  await expect(page.getByText('E2E Category', { exact: true })).toBeVisible();

  // 2. Дубликат slug → ошибка формы (баннер внутри модалки).
  await clickUntil(page, 'category-create-open', (t) =>
    expect(page.getByTestId('category-form')).toBeVisible({ timeout: t }),
  );
  await page.getByTestId('category-name').fill('E2E Category Two');
  await page.getByTestId('category-slug').fill('e2e-category');
  await page.getByTestId('category-submit').click();
  await expect(page.getByTestId('admin-error')).toContainText('уже существует');
  await page.getByTestId('category-cancel').click();

  // 3. Создание товара за 250 ₽.
  await gotoReady(page, '/admin/menu/products');
  await expect(page.getByTestId(/^product-edit-/).first()).toBeVisible({ timeout: 15_000 });
  await clickUntil(page, 'product-create-open', (t) =>
    expect(page.getByTestId('product-form')).toBeVisible({ timeout: t }),
  );
  await submitWithRetry(
    page,
    'product-submit',
    (t) => expect(page.getByTestId('product-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('product-name').fill('E2E Probe Burger');
        await page.getByTestId('product-price').fill('250');
      },
    },
  );
  await expect(productRow(page, 'E2E Probe Burger')).toBeVisible();

  // 4. Витрина видит товар и цену «250,00 ₽».
  await gotoReady(page, '/client/menu');
  const card = page.getByTestId('product-card').filter({ hasText: 'E2E Probe Burger' });
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(card).toContainText('250,00');

  // 5. Смена цены на 300 ₽.
  await gotoReady(page, '/admin/menu/products');
  const editButton = productRow(page, 'E2E Probe Burger').getByTestId(/^product-edit-/);
  await clickUntil(page, editButton, (t) => expect(page.getByTestId('product-form')).toBeVisible({ timeout: t }));
  await submitWithRetry(
    page,
    'product-submit',
    (t) => expect(page.getByTestId('product-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('product-price').fill('300');
      },
    },
  );
  await expect(productRow(page, 'E2E Probe Burger')).toContainText('300,00');

  await gotoReady(page, '/client/menu');
  const editedCard = page.getByTestId('product-card').filter({ hasText: 'E2E Probe Burger' });
  await expect(editedCard).toBeVisible({ timeout: 10_000 });
  await expect(editedCard).toContainText('300,00');

  // 6. Удаление товара через подтверждение.
  await gotoReady(page, '/admin/menu/products');
  const deleteButton = productRow(page, 'E2E Probe Burger').getByTestId(/^product-delete-/);
  await clickUntil(page, deleteButton, (t) => expect(page.getByTestId('confirm-delete')).toBeVisible({ timeout: t }));
  await page.getByTestId('confirm-delete').click();
  await expect(productRow(page, 'E2E Probe Burger')).toHaveCount(0);

  // 7. Витрина больше не показывает товар.
  await gotoReady(page, '/client/menu');
  await expect(page.getByTestId('product-card').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('product-card').filter({ hasText: 'E2E Probe Burger' })).toHaveCount(0);
});

test('характеристики товара: валидация старой цены → создание 250/200/15мин/350г/600ккал → колонка → правка сохраняется', async ({ page }) => {
  await loginAsTenantStaff(page);

  await gotoReady(page, '/admin/menu/products');
  await expect(page.getByTestId(/^product-edit-/).first()).toBeVisible({ timeout: 15_000 });
  await clickUntil(page, 'product-create-open', (t) =>
    expect(page.getByTestId('product-form')).toBeVisible({ timeout: t }),
  );

  // 1. Старая цена ≤ текущей → клиентская валидация (mirror backend: строго больше).
  await submitWithRetry(
    page,
    'product-submit',
    (t) =>
      expect(page.getByTestId('product-form-error')).toContainText('Старая цена должна быть больше текущей', {
        timeout: t,
      }),
    {
      fill: async () => {
        await page.getByTestId('product-name').fill('E2E Characteristics Burger');
        await page.getByTestId('product-price').fill('250');
        await page.getByTestId('product-old-price').fill('200');
      },
    },
  );

  // 2. Исправляем старую цену и заполняем характеристики.
  await submitWithRetry(
    page,
    'product-submit',
    (t) => expect(page.getByTestId('product-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('product-name').fill('E2E Characteristics Burger');
        await page.getByTestId('product-price').fill('250');
        await page.getByTestId('product-old-price').fill('300');
        await page.getByTestId('product-prep-time').fill('15');
        await page.getByTestId('product-weight').fill('350');
        await page.getByTestId('product-calories').fill('600');
      },
    },
  );
  await expect(productRow(page, 'E2E Characteristics Burger')).toContainText('250,00');

  // 3. Колонка характеристик: «15 мин · 350 г · 600 ккал».
  const row = productRow(page, 'E2E Characteristics Burger');
  await expect(row).toContainText('15 мин');
  await expect(row).toContainText('350 г');
  await expect(row).toContainText('600 ккал');

  // 4. Перезагрузка страницы — характеристики сохраняются.
  await gotoReady(page, '/admin/menu/products');
  const reloadedRow = productRow(page, 'E2E Characteristics Burger');
  await expect(reloadedRow).toContainText('15 мин');
  await expect(reloadedRow).toContainText('350 г');
  await expect(reloadedRow).toContainText('600 ккал');

  // 5. Правка: время 20 мин, вес 400 г.
  const editButton = reloadedRow.getByTestId(/^product-edit-/);
  await clickUntil(page, editButton, (t) => expect(page.getByTestId('product-form')).toBeVisible({ timeout: t }));
  await submitWithRetry(
    page,
    'product-submit',
    (t) => expect(page.getByTestId('product-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('product-name').fill('E2E Characteristics Burger');
        await page.getByTestId('product-price').fill('250');
        await page.getByTestId('product-old-price').fill('300');
        await page.getByTestId('product-prep-time').fill('20');
        await page.getByTestId('product-weight').fill('400');
        await page.getByTestId('product-calories').fill('600');
      },
    },
  );
  await expect(productRow(page, 'E2E Characteristics Burger')).toContainText('20 мин');
  await expect(productRow(page, 'E2E Characteristics Burger')).toContainText('400 г');

  // 6. Уборка.
  await gotoReady(page, '/admin/menu/products');
  const deleteButton = productRow(page, 'E2E Characteristics Burger').getByTestId(/^product-delete-/);
  await clickUntil(page, deleteButton, (t) => expect(page.getByTestId('confirm-delete')).toBeVisible({ timeout: t }));
  await page.getByTestId('confirm-delete').click();
  await expect(productRow(page, 'E2E Characteristics Burger')).toHaveCount(0);
});

test('stop-list товар: витрина скрывает, админка видит группы модификаторов (F1)', async ({ page }) => {
  await loginAsTenantStaff(page);

  // 1. Создание товара.
  await gotoReady(page, '/admin/menu/products');
  await expect(page.getByTestId(/^product-edit-/).first()).toBeVisible({ timeout: 15_000 });
  await clickUntil(page, 'product-create-open', (t) =>
    expect(page.getByTestId('product-form')).toBeVisible({ timeout: t }),
  );
  await submitWithRetry(
    page,
    'product-submit',
    (t) => expect(page.getByTestId('product-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('product-name').fill('E2E Stoplist Burger');
        await page.getByTestId('product-price').fill('100');
      },
    },
  );
  await expect(productRow(page, 'E2E Stoplist Burger')).toBeVisible();

  // 2. В stop-list: кнопка меняет текст на «Вернуть в меню», витрина скрывает товар.
  // Мутация асинхронная (mock-латентность + перезагрузка списка), поэтому между
  // кликами ждём стабилизации состояния — иначе повторный клик переключает обратно.
  await toggleUntilState(page, productRow(page, 'E2E Stoplist Burger'), 'Вернуть в меню');
  await gotoReady(page, '/client/menu');
  await expect(page.getByTestId('product-card').filter({ hasText: 'E2E Stoplist Burger' })).toHaveCount(0, {
    timeout: 10_000,
  });

  // 3. Админ-страница модификаторов: товар виден в списке, группа создаётся.
  await gotoReady(page, '/admin/menu/modifiers');
  const productSelect = page.getByTestId('modifier-product');
  await expect
    .poll(async () => (await productSelect.locator('option').allTextContents()).includes('E2E Stoplist Burger'), {
      timeout: 15_000,
    })
    .toBe(true);
  await productSelect.selectOption({ label: 'E2E Stoplist Burger' });
  await clickUntil(page, 'modifier-create-open', (t) =>
    expect(page.getByTestId('modifier-form')).toBeVisible({ timeout: t }),
  );
  await submitWithRetry(
    page,
    'modifier-submit',
    (t) => expect(page.getByTestId('modifier-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('modifier-name').fill('Stoplist Toppings');
        await page.getByTestId('modifier-max-select').fill('2');
      },
    },
  );
  const groupCard = page.locator('fieldset').filter({ hasText: 'Stoplist Toppings' });
  await expect(groupCard).toBeVisible({ timeout: 10_000 });

  // 4. Опция внутри группы видна в админке (несмотря на stop-list).
  const addOption = groupCard.getByTestId(/^option-add-/);
  await clickUntil(page, addOption, (t) => expect(page.getByTestId('option-form')).toBeVisible({ timeout: t }));
  await submitWithRetry(
    page,
    'option-submit',
    (t) => expect(page.getByTestId('option-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('option-name').fill('Cheese');
        await page.getByTestId('option-price').fill('50');
      },
    },
  );
  await expect(groupCard).toContainText('Cheese');

  // 5. Уборка: опция → группа → товар.
  const optionRow = groupCard.locator('li').filter({ hasText: 'Cheese' });
  const optionDelete = optionRow.getByTestId(/^option-delete-/);
  await clickUntil(page, optionDelete, (t) => expect(page.getByTestId('confirm-delete')).toBeVisible({ timeout: t }));
  await page.getByTestId('confirm-delete').click();
  await expect(groupCard).not.toContainText('Cheese');

  const groupDelete = groupCard.getByTestId(/^modifier-delete-/);
  await clickUntil(page, groupDelete, (t) => expect(page.getByTestId('confirm-delete')).toBeVisible({ timeout: t }));
  await page.getByTestId('confirm-delete').click();
  await expect(groupCard).toHaveCount(0);

  await gotoReady(page, '/admin/menu/products');
  const productDelete = productRow(page, 'E2E Stoplist Burger').getByTestId(/^product-delete-/);
  await clickUntil(page, productDelete, (t) => expect(page.getByTestId('confirm-delete')).toBeVisible({ timeout: t }));
  await page.getByTestId('confirm-delete').click();
  await expect(productRow(page, 'E2E Stoplist Burger')).toHaveCount(0);
});

/** Модалка пикера иконок: вложенная [role=dialog], отличается от модалки формы. */
function pickerModal(page: Page): Locator {
  return page.locator('[role="dialog"]').filter({ has: page.getByTestId('icon-picker') });
}

/** Строка карточки категории по названию (id неизвестен заранее). */
function categoryRow(page: Page, name: string): Locator {
  return page.locator('[data-testid^="category-row-"]').filter({ hasText: name });
}

test('категория: иконка через пикер → submit → персистентность после reload → правка → очистка', async ({ page }) => {
  await loginAsTenantStaff(page);

  // 1. Создание категории с иконкой (поиск в пикере: «taco» → fluent-emoji:taco).
  await gotoReady(page, '/admin/menu/categories');
  await expect(page.getByTestId(/^category-edit-/).first()).toBeVisible({ timeout: 15_000 });
  await clickUntil(page, 'category-create-open', (t) =>
    expect(page.getByTestId('category-form')).toBeVisible({ timeout: t }),
  );
  await page.getByTestId('category-name').fill('E2E Icon Category');
  await clickUntil(page, 'category-icon-open', (t) =>
    expect(page.getByTestId('icon-picker')).toBeVisible({ timeout: t }),
  );
  await page.getByTestId('icon-search').fill('taco');
  await expect(page.getByTestId('icon-option-fluent-emoji-taco')).toBeVisible({ timeout: 10_000 });
  await page.getByTestId('icon-option-fluent-emoji-taco').click();
  await expect(page.getByTestId('icon-selected')).toContainText('fluent-emoji:taco');

  // 2. Закрыть модалку пикера (✕ с testid modal-close) и сохранить категорию.
  await pickerModal(page).getByTestId('modal-close').click();
  await expect(page.getByTestId('icon-picker')).toHaveCount(0);
  await page.getByTestId('category-submit').click();
  await expect(page.getByTestId('category-form')).toHaveCount(0);
  await expect(page.getByText('E2E Icon Category', { exact: true })).toBeVisible();

  // 3. Персистентность: reload (mock-меню живёт в sessionStorage) → иконка на месте.
  await page.reload();
  await expect(categoryRow(page, 'E2E Icon Category')).toBeVisible({ timeout: 15_000 });
  const editButton = categoryRow(page, 'E2E Icon Category').getByTestId(/^category-edit-/);
  await clickUntil(page, editButton, (t) => expect(page.getByTestId('category-form')).toBeVisible({ timeout: t }));
  await expect(page.getByTestId('category-icon-preview')).toBeVisible();
  await expect(page.getByTestId('category-icon-name')).toHaveText('fluent-emoji:taco');

  // 4. Очистка: пикер → «Убрать» → submit.
  await clickUntil(page, 'category-icon-open', (t) =>
    expect(page.getByTestId('icon-picker')).toBeVisible({ timeout: t }),
  );
  await page.getByTestId('icon-clear').click();
  await expect(page.getByTestId('icon-selected')).toHaveCount(0);
  await pickerModal(page).getByTestId('modal-close').click();
  await page.getByTestId('category-submit').click();
  await expect(page.getByTestId('category-form')).toHaveCount(0);

  // 5. После reload иконка очищена.
  await page.reload();
  await expect(categoryRow(page, 'E2E Icon Category')).toBeVisible({ timeout: 15_000 });
  const editAgain = categoryRow(page, 'E2E Icon Category').getByTestId(/^category-edit-/);
  await clickUntil(page, editAgain, (t) => expect(page.getByTestId('category-form')).toBeVisible({ timeout: t }));
  await expect(page.getByTestId('category-icon-preview')).toHaveCount(0);
  await page.getByTestId('category-cancel').click();

  // 6. Уборка: удалить категорию.
  const deleteButton = categoryRow(page, 'E2E Icon Category').getByTestId(/^category-delete-/);
  await clickUntil(page, deleteButton, (t) => expect(page.getByTestId('confirm-delete')).toBeVisible({ timeout: t }));
  await page.getByTestId('confirm-delete').click();
  await expect(categoryRow(page, 'E2E Icon Category')).toHaveCount(0);
});

test('товар: сегмент «Иконка» → выбор → подсказка → submit → персистентность → правка', async ({ page }) => {
  await loginAsTenantStaff(page);

  // 1. Создание товара: вкладка «Иконка», выбор через пикер.
  await gotoReady(page, '/admin/menu/products');
  await expect(page.getByTestId(/^product-edit-/).first()).toBeVisible({ timeout: 15_000 });
  await clickUntil(page, 'product-create-open', (t) =>
    expect(page.getByTestId('product-form')).toBeVisible({ timeout: t }),
  );
  await submitWithRetry(
    page,
    'product-submit',
    (t) => expect(page.getByTestId('product-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('product-name').fill('E2E Icon Burger');
        await page.getByTestId('product-price').fill('250');
        await page.getByTestId('product-media-icon').click();
        await expect(page.getByTestId('icon-picker')).toBeVisible({ timeout: 10_000 });
        await page.getByTestId('icon-search').fill('taco');
        await expect(page.getByTestId('icon-option-fluent-emoji-taco')).toBeVisible({ timeout: 10_000 });
        await page.getByTestId('icon-option-fluent-emoji-taco').click();
        await expect(page.getByTestId('icon-selected')).toContainText('fluent-emoji:taco');
      },
    },
  );
  await expect(productRow(page, 'E2E Icon Burger')).toBeVisible();

  // 2. Персистентность: reload → правка → иконка на месте, подсказка на вкладке.
  await page.reload();
  await expect(productRow(page, 'E2E Icon Burger')).toBeVisible({ timeout: 15_000 });
  const editButton = productRow(page, 'E2E Icon Burger').getByTestId(/^product-edit-/);
  await clickUntil(page, editButton, (t) => expect(page.getByTestId('product-form')).toBeVisible({ timeout: t }));
  await expect(page.getByTestId('product-icon-preview')).toBeVisible();
  await page.getByTestId('product-media-icon').click();
  await expect(page.getByTestId('icon-selected')).toContainText('fluent-emoji:taco');
  await expect(page.getByText('Иконка показывается на витрине, если фото не загружено')).toBeVisible();

  // 3. Иконка не зависит от фото: сохранить без изменений (оба поля независимы).
  await submitWithRetry(
    page,
    'product-submit',
    (t) => expect(page.getByTestId('product-form')).toHaveCount(0, { timeout: t }),
    {
      fill: async () => {
        await page.getByTestId('product-name').fill('E2E Icon Burger');
        await page.getByTestId('product-price').fill('250');
      },
    },
  );
  await expect(productRow(page, 'E2E Icon Burger')).toContainText('250,00');

  // 4. Уборка: удалить товар.
  const deleteButton = productRow(page, 'E2E Icon Burger').getByTestId(/^product-delete-/);
  await clickUntil(page, deleteButton, (t) => expect(page.getByTestId('confirm-delete')).toBeVisible({ timeout: t }));
  await page.getByTestId('confirm-delete').click();
  await expect(productRow(page, 'E2E Icon Burger')).toHaveCount(0);
});