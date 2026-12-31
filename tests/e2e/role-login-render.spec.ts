import { expect, test } from '@playwright/test';
import { gotoReady } from './helpers';

/**
 * Регрессия рендера вложенных ролевых экранов входа.
 *
 * Коммит 19fe45b показал: login.vue без <NuxtPage/> «проглатывал» дочерние
 * маршруты /admin/login/{owner,manager,staff}, а API/редирект-e2e этого
 * не замечали. Здесь мы проверяем именно ВИДИМЫЙ контент каждого экрана:
 * обёртку (data-testid), заголовок роли и форму. Немой отказ рендера
 * (пустая страница/родитель без <NuxtPage/>) теперь роняет гейт.
 */

const ROLE_PAGES = [
  {
    path: '/admin/login/owner',
    wrapper: 'owner-login',
    heading: 'Вход для владельца точки',
    form: 'login-form',
    field: 'login-email',
  },
  {
    path: '/admin/login/manager',
    wrapper: 'manager-login',
    heading: 'Вход для менеджера',
    form: 'login-form',
    field: 'login-email',
  },
  {
    path: '/admin/login/staff',
    wrapper: 'staff-login',
    heading: 'Вход для сотрудника',
    form: 'login-form',
    field: 'login-email',
  },
  {
    path: '/admin/login',
    wrapper: null, // общий экран без собственного testid обёртки
    heading: 'Вход для персонала',
    form: 'login-form',
    field: 'login-email',
  },
  {
    path: '/courier/login',
    wrapper: 'courier-login',
    heading: 'Вход курьера',
    form: 'login-form',
    field: 'login-email',
  },
  {
    path: '/platform/login',
    wrapper: 'platform-login',
    heading: 'Вход для платформы',
    form: 'login-form',
    field: 'login-email',
  },
  {
    path: '/client/login',
    wrapper: 'client-login',
    heading: 'Вход для покупателя',
    form: 'customer-login-form',
    field: 'customer-login-identifier',
  },
] as const;

for (const page of ROLE_PAGES) {
  test(`рендер экрана ${page.path}: заголовок и форма видны`, async ({ page: pw }) => {
    await gotoReady(pw, page.path);

    // Заголовок роли — главный индикатор, что дочерний маршрут реально смонтирован.
    await expect(
      pw.getByRole('heading', { name: page.heading, level: 1 }),
    ).toBeVisible();

    if (page.wrapper) {
      await expect(pw.getByTestId(page.wrapper)).toBeVisible();
    }

    // Форма и её ключевое поле отрендерены (не только URL/редирект).
    await expect(pw.getByTestId(page.form)).toBeVisible();
    await expect(pw.getByTestId(page.field)).toBeVisible();
  });
}
