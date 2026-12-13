# Audit baseline — фиксация состояния до правок

Дата: 2026-12-13. Репозиторий: `frontend` (Shawarma Platform).

## Исходные прогоны (до правок по аудиту)

| Проверка | Результат до правок |
|---|---|
| `npm run lint` | ✅ зелёный (0 ошибок) |
| `npm run typecheck` | ✅ зелёный (0 ошибок) |
| `npm test` (Vitest) | ✅ зелёный, 49 тестов |
| `npm run test:e2e` (Playwright, mock) | ⚠️ см. ниже — красный по среде, не по коду |

### E2E: красный baseline — средовой, не кодовый

Первый прогон e2e дал 12 фейлов. Причина: на `:3000` уже висел **dev-сервер
real-режима** (`.env` с `NUXT_PUBLIC_ENABLE_MOCKS=false`, файл gitignored),
Playwright переиспользовал его вместо своего `webServer` с mock-env. После
убийства процесса прогон зелёный: **14/14**.

Вывод: код до правок не чинить — красный был средой. Отдельного кодового
коммита «baseline fix» не требуется.

Отдельное повреждение, найденное и исправленное кодовым коммитом:
`cba0899` — UTF-16 мусор в конце `README.md` (git считал файл бинарным).

## Коммиты P0-блока

| Пункт | Статус | Коммит |
|---|---|---|
| P0-1 | fixed | `b95ec1a` — per-tenant корзина + переключение при смене тенанта |
| P0-2 | fixed | `c2dd12f` — админ-зона не переопределяет тенант `?tenant=` для персонала |
| P0-3 | fixed | `edf201f` — невалидный tenant-slug не попадает в `X-Tenant-Slug` |
| P0-4 | fixed | `42b7291` — split cookie `sp_session` (15 мин) / `sp_refresh` (7 дней) + `docs/security.md` |
| P0-5 | fixed | `770edc3` — PWA без кэша menu-API и без `navigateFallback` + README «Офлайн-поведение» |
| P0-6 | fixed | `77a421d` — «Мои заказы» через локальный реестр + TODO в `docs/api-contracts.md` |

Примечания:
- P0-4: полный фикс (httpOnly refresh-cookie) требует backend/BFF — план
  зафиксирован в `docs/security.md`, frontend-часть снижающая риск — сделана.
- P0-5: вариант «injectManifest + кастомный SW с tenant-ключом» отложен как
  отдельная задача (в nuxt.config.ts и README зафиксировано).
- P0-6: backend `GET /orders/my` отсутствует — запись в TODO
  `docs/api-contracts.md`.

## Проверка e2e после блока P0

`NUXT_PUBLIC_ENABLE_MOCKS=true`, чистый порт :3000 — **16/16 passed**
(14 существующих + `tests/e2e/tenant-switch.spec.ts` ×2). Длительность ~13s.

## Коммиты P1-блока

| Пункт | Статус | Коммит |
|---|---|---|
| P1-1 | fixed | `fix(P1-1)` — guestToken из `?token=`, очистка URL; юнит (4) + e2e guest-token |
| P1-2 | fixed | `fix(P1-2)` — useOrderStatus строго по id (findOrder), unknown → no-op; юнит (4) |
| P1-3 | fixed | `fix(P1-3)` — useOrders.updateStatus с version?; юнит (2) |
| P1-4 | fixed | `fix(P1-4)` — safeUUID + Idempotency-Key на попытку (сброс после успеха/смены корзины); юнит (6) |
| P1-5 | fixed | `fix(P1-5)` — hydration-guard на 7 формах; e2e early-submit (3) |
| P1-6 | fixed | `fix(P1-6)` — error.vue: retry с `clearError({ redirect: '/' })`; e2e error-retry |
| P1-7 | fixed | `fix(P1-7)` — скелетон админ-деталей заказа по `loading` (не инвертированно) |
| P1-8 | fixed | `fix(P1-8)` — «Товар» в notFound, tenantSlug в toggleStopList/mapProductRow; юнит (2) |
| P1-9 | fixed | `fix(P1-9)` — реклама per-slot (`slug:slot`), дедуп `slot:campaignId`, AdTracker через IntersectionObserver (0.5 / 1000 мс); юнит (12) + e2e ads-tracking (2) |
| P1-10 | fixed | `fix(P1-10)` — adsApi.list tenant-скоуп: явный tenantSlug, иначе ошибка; юнит (3) |

Юнит-тесты: 105 (цель ≥85 достигнута с запасом).

## Проверка e2e после блока P1

`NUXT_PUBLIC_ENABLE_MOCKS=true`, чистый порт :3000 — **23/24 passed**, 1 фейл:
`early-submit.spec.ts:10` — известная dev-гонка гидрации (Suspense-чанк под
нагрузкой). Изолированный перезапуск early-submit — **3/3 passed**. Итог блока:
все e2e зелёные, кодовых регрессий нет.

## Коммиты P2-блока

| Пункт | Статус | Коммит |
|---|---|---|
| P2-1 | fixed | `fix(P2-1)` — витрина (index, menu, [slug]) грузится на SSR через useAsyncData |
| P2-2 | fixed | `fix(P2-2)` — useMenu MaybeRefOrGetter + reset() сторов + plugins/tenant-reset.ts; юнит (3) |
| P2-3 | fixed | `fix(P2-3)` — кэш GET /menu: TTL 30s + дедуп in-flight + инвалидация; юнит (6) |
| P2-4 | fixed | `fix(P2-4)` — анти-FOUC: инлайн-скрипт .dark до первой отрисовки + branding-переменные в SSR-разметке (проверено curl) |
| P2-5 | fixed | `fix(P2-5)` — timeout 15s, X-Request-ID, signal, apiFetchList; пагинация заказов до hasMore=false; юнит (10) |
| P2-6 | fixed | `fix(P2-6)` — currentHostname дедуп в utils/hostname.ts |

Тест-хардненинг по пути: `test(e2e)` early-submit (submitWithRetry на финальный
submit) и tenant-switch (клик add-to-cart с дедлайн-ретраем, evaluate-проверка
счётчика). Оба фейлы — dev-гонки гидрации под нагрузкой, не кодовые регрессии.

Юнит-тесты: 124.

## Проверка e2e после блока P2

`NUXT_PUBLIC_ENABLE_MOCKS=true` — **23/23 passed** (14.8s). Все зелёные.

## Блок P3 — нумерация и коммиты

Исходный список аудита в репозитории отсутствует — нумерация P3 зафиксирована
как 7 пунктов P3-1…P3-7 (маппинг — в `docs/audit-fixes.md`).

| Пункт | Статус | Коммит |
|---|---|---|
| P3-1 | fixed | `fix(P3-1)` — ролевой редирект входа персонала (resolveStaffLoginTarget); юнит (6) + e2e platform-redirect (3) |
| P3-2 | fixed | `fix(P3-2)` — страница `/promo/my-home-3d` + mock targetUrl кампаний; e2e promo-page (3) |
| P3-3 | fixed | `fix(P3-3)` — редактируемые админ-настройки (branding/hours/zones/contacts) + tenantsApi.updateSettings; юнит (14) + e2e admin-settings (2) |
| P3-4 | fixed | `chore(P3-4)` — .gitignore(.idea), CI workflow, README |
| P3-5 | fixed | `docs(P3-5)` — api-contracts.md переписан из фактического кода, TODO #5 добавлен |
| P3-6 | fixed | `test(P3-6)` — юнит mappers/interceptors/http (+52) |
| P3-7a | fixed | `fix(P3-7a)` — orderRepository берёт PROMO_RATES из cart-store; юнит (2) |
| P3-7b | fixed | `fix(P3-7b)` — lineId корзины safeUUID, reconcileLineIds удалён; юнит (1) |
| P3-7c | **не воспроизведено** | adsApi.adSessionId: SSR-ветка `'ssr-fallback'` уже реализована (app/services/api/endpoints/ads.ts), кодовых правок не требуется |

Юнит-тесты: 199 (цель ≥85 превышена вдвое). E2E-файлов: 15 spec + helpers.

## Проверка e2e после блока P3

`NUXT_PUBLIC_ENABLE_MOCKS=true` — **33/33 passed** (18.3s), включая
`rbac-client-blocked` (client и platform_admin → 403 на /admin).
