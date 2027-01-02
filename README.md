# Shawarma Platform — frontend

Стартовый фронтенд мульти-тенантной платформы для шаурмичных и точек общепита.
Nuxt 4 + Vue 3 (Composition API) + TypeScript (strict) + Pinia + Tailwind CSS 4.
PWA-ready, три поверхности: **клиент** (витрина), **админ** (тенант),
**платформа** (SaaS-владелец). Backend — отдельный проект; в репозитории
только frontend с полным mock-слоем и подготовленными API-контрактами.

## Быстрый старт

```bash
npm install          # postinstall запускает nuxt prepare
cp .env.example .env # при необходимости поправьте значения
npm run dev          # http://localhost:3000
```

Mock-режим включён по умолчанию (`NUXT_PUBLIC_ENABLE_MOCKS=true`) — приложение
работает полностью без backend.

### Демо-входы (mock)

| Зона | Email | Роль |
|---|---|---|
| `/admin/login` | `owner@example.local` | `tenant_owner` (тенант `demo-shaurma`) |
| `/admin/login` | `manager@example.local` | `tenant_manager` (тенант `demo-shaurma`; настройки read-only) |
| `/platform/login` | `admin@example.local` | `platform_admin` |

Пароль — любой от 8 символов (например, `demo-password`).

Правило ролей в mock (префикс email, `authRepository.ts`): `admin@…` →
`platform_admin`; `manager@…` → `tenant_manager`; любой другой email →
`tenant_owner`.

## Скрипты

| Скрипт | Назначение |
|---|---|
| `npm run dev` | dev-сервер |
| `npm run build` / `npm run preview` | production build / просмотр |
| `npm run lint` / `lint:fix` | ESLint (@nuxt/eslint) |
| `npm run typecheck` | vue-tsc |
| `npm test` | Vitest — юнит-тесты (stores, utils, services/api, mappers, interceptors) |
| `npm run test:e2e` | Playwright E2E в mock-режиме (client-order, admin-menu, queue, platform, tenant-switch, guest-token, early-submit, platform-redirect, promo, admin-settings и др.) |
| `npm run icons:generate` | PWA-иконки без внешних зависимостей |
| `npm run icons:subset` | пересборка offline-подмножества Iconify (`app/assets/icons/*.json`) |

Первый запуск e2e: `npx playwright install chromium`.

Если dev-сервер уже запущен на другой порте, укажите его:
`E2E_BASE_URL=http://localhost:3123 npx playwright test` — Playwright
переиспользует существующий сервер вместо запуска своего (`webServer.reuseExistingServer`).

## Переменные окружения (.env.example)

- `NUXT_PUBLIC_API_BASE_URL` — база real API (пусто в mock-режиме).
- `NUXT_PUBLIC_ENABLE_MOCKS` — `true`/`false`: mock или real API.
- `NUXT_PUBLIC_DEFAULT_TENANT_SLUG` — fallback-тенант для разработки.
- `NUXT_PUBLIC_APP_NAME`, `NUXT_PUBLIC_SUPPORT_EMAIL`.

## Мультитенантность

Тенант резолвится: **subdomain → `?tenant=` → default из env**; в real API
передается заголовком `X-Tenant-Slug`. Подробности: `docs/tenant-resolution.md`.

## Офлайн-поведение (PWA)

Service worker кэширует **только статику**: бандлы `_nuxt/*` и картинки.
API-ответы (меню, заказы, очередь) не кэшируются:
- тенант передаётся заголовком `X-Tenant-Slug`, а URL одинаковый — кэш по URL
  отдавал бы меню чужого тенанта;
- real API живёт на другом origin и всё равно не матчился бы паттерном.

`navigateFallback` отключён: приложение SSR, сервер сам отдаёт HTML на любую
навигацию. Итог — офлайн работают только уже загруженные/закэшированные
страницы-шеллы и статика; данные требуют сети. Безопасный кэш меню с tenant-ключом
— отдельная задача (injectManifest + кастомный SW с `cacheKeyWillBeUsed`).

## Структура

- `app/pages` — маршруты трёх зон + ролевой хаб `/`.
- `app/components/{ui,layout,domain}` — презентационные, каркасные и доменные компоненты.
- `app/stores` (+ `stores/domain/*`) — Pinia по доменам, без смешивания поверхностей.
- `app/services/api` — `http.ts` ($fetch, заголовки) + `interceptors.ts` (реализованный
  401-refresh: in-flight lock, тихий retry запроса) + `cookies.ts` (разделение
  `sp_session`/`sp_refresh`; refresh-токен в real-режиме — httpOnly-cookie backend,
  зеркала контракта S3) и endpoints.
- `app/services/mock` — данные и репозитории; переключение через `isMockMode()`.
- `app/utils` — доменно-привязанные утилиты (деньги в копейках, tenant, permissions, даты).
- `docs/` — architecture, api-contracts, mock-data, rbac, tenant-resolution.

Подробнее: [docs/architecture.md](docs/architecture.md).

## Замечания

- Все суммы — целые копейки (`MoneyCents`); форматирование — `utils/money.ts`.
- My Home 3D — teaser-заглушка с lazy-компонентом сцены (без Three.js),
  готов к подключению реальной 3D-сцены.
- Push-уведомления — placeholder разрешения (реальный VAPID-push с backend).
- UI-тексты на русском, валюта RUB, стили нейтральные (без сторонних UI-китов).
- Иконки меню (A2–A8): у категорий и товаров поле `icon` (`set:name`, iconify); витрина
  рендерит плитками, админ-формы — IconPicker. Источник — offline-подмножество
  `app/assets/icons` (пересборка `npm run icons:subset`), запросов к api.iconify.design нет.
  Расширенный поиск (O3) — опция только админ-пикера в реальном режиме
  (`isMockMode() === false`): бесплатный публичный `https://api.iconify.design/search`
  и превью SVG `https://api.iconify.design/{prefix}/{name}.svg` в `<img>`; при желании
  base URL можно заменить на self-hosted инстанс Iconify API (см. `docs/api-contracts.md`).
  Витрина и mock-режим в сеть не ходят; имя вне subset сохраняется, но на витрине
  будет `DEFAULT_ICON` — добавьте его в `scripts/build-icons.mjs` и пересоберите subset.
- Профиль клиента (B3–B5): `/client/profile` — просмотр + редактирование
  (`PATCH /auth/me`): гейт `currentPassword` при смене email/phone у аккаунта С паролем,
  inline-ошибки 409/422/401 под полями; экшены `updateProfile`/`refreshUser` в auth-store.
- Новых env-переменных эпики A/B не добавили: переключение mock/real осталось
  `NUXT_PUBLIC_ENABLE_MOCKS` (см. `.env.example`).

## CI

GitHub Actions (`.github/workflows/ci.yml`): `lint → typecheck → unit` затем
`e2e` (Playwright chromium, mock-режим). E2E поднимает свой dev-сервер через
`webServer` с `NUXT_PUBLIC_ENABLE_MOCKS=true` — backend и `.env` не нужны.
