# Audit fixes — Round 2: итоговый отчёт

Дата: 2026-12-14. Репозиторий: `frontend` (Shawarma Platform, Nuxt 4).
Второй раунд по итогам ревью: пункты N1–N10 (N9 — 9 подпунктов), по атомарному
коммиту на пункт. Порядок: baseline → N1 → … → N10; полный e2e после N1–N5
и в конце; после каждого пункта — lint + typecheck + unit.

## Таблица: пункт → статус → коммит → тесты

| ID | Статус | Коммит | Тесты |
|---|---|---|---|
| baseline (красное до правок) | fixed | `7cab6db` — сброс stale-баннеров в настройках (порядко-зависимый flake admin-settings:37) | e2e admin-settings (2) |
| N1 | fixed | `910f70a` — user в `sp_refresh` (7 дней), `sp_session` — только access (15 мин); `readSessionCookie` отдаёт сессию пока жив refresh; проактивный refresh в `withRefresh` и `realtime.open()`; mock-refresh в реестре sessionStorage; `docs/security.md` | юнит session-cookies (8), mock refresh (4); e2e session-expiry (2) |
| N2 | fixed | `0ff79d2` — cap auth-ретраев realtime (≤2 refresh на скоуп, сброс при connect/disconnect); `docs/realtime.md` | юнит realtime-store (6, включая cap) |
| N3 | fixed | `88e0aaa` — `git rm -r --cached .idea` | `git ls-files \| grep .idea` → пусто |
| N4 | fixed | `107ce26` — `MaybeRefOrGetter` tenantSlug во всех доменных композиблах; `reset()` у доменных сторов + tenant-reset; реактивные ключи useAsyncData + watch | юнит tenant-reset (6), reactive-tenant-slug (6), menu-reset (1), ads-reset (2) |
| N5 | fixed | `5351c26` — cookie `sp_tenant_slug` как источник резолва (client: query>cookie>session>default; admin: session>query>cookie>default — защита P0-2 сохранена); `TenantQuickSwitch.vue` (mock-only); `docs/tenant-resolution.md` | юнит tenant (29, cookie-кейсы); e2e tenant-context (2) |
| N6 | fixed | `5b11a12` — `/platform` ролевой хаб (platform_admin → /platform/tenants, персонал → /admin, гость → login) | e2e platform-index (3) |
| N7 | fixed | `3322be6` — настройки read-only для tenant_manager (`fieldset disabled`, banner, guard `hasPermission`); mock `manager@example.local` → tenant_manager; README + `docs/rbac.md` | e2e settings-rbac (2) + admin-settings (2) регрессия |
| N8 | fixed | `66f07b2` — retry GET:1 / мутации:0 (`retryStatusCodes`/`retryDelay` сделаны ЯВНЫМИ в `http.ts` — R3-1, до этого полагались на дефолты ofetch); пагинация /admin/orders (PAGE_SIZE=20, `orders-pagination`) — R3-2 перевела её на server-driven `ordersApi.listPage` (один запрос на страницу, meta из backend; клиентский `paginate()` удалён); +20 фоллер-заказов mock (26 total); CI `.github/workflows/ci.yml` (lint/typecheck/unit/build) | юнит http (8), orders-pagination (10); e2e orders-pagination (1) |
| N9-1 | fixed | `b75484d` — `toCents` без float-умножения: строковый разбор, half-up по третьей цифре, экспонента не принимается | юнит money (9) |
| N9-2 | fixed | `ca905cd` — кэш `Intl.NumberFormat` в Map (locale+currency+options) | юнит money (кэш-тест) |
| N9-3 | fixed | `92ff2b8` — toast id `toast-<safeUUID()>`, модульный счётчик удалён | юнит ui (2) |
| N9-4 | fixed | `eeb3804` — mock `me()` читает сессию из cookie; нет сессии → 401 (не «вечный» demo-owner) | юнит mock-auth-me (2) |
| N9-5 | fixed | `20ff52b` — `CartModifier.modifierId` обязателен; `validateCartIntegrity` блокирует отправку повреждённой позиции; `toCreateOrderBody` без тихого фильтра (throw `INVALID_MODIFIER`) | юнит checkout-integrity (3), mappers (38, обновлён) |
| N9-6 | fixed | `ceab07a` — dev-only logger (`import.meta.dev`); console.info/warn → logger в api.client/pwa.client/notifications; realtime.client console не имел; error-handler console.error оставлен (реальная ошибка) | юнит logger (3) |
| N9-7 | fixed | `5e6baf7` — мёртвый `$api`-провайдер удалён (0 потребителей, grep); лог режима — через logger | юнит api-client (1) |
| N9-8 | fixed | `5d40ff9` — `MyHome3DTeaser`: `creative` через computed (reactive) | e2e promo-page (3) регрессия |
| N9-9 | fixed | `dbd8cfe` — `TenantSlug`-алиас (AuthUser/Tenant/резолвер); `adSessionId` SSR-ветка — safeUUID() per-call вместо общей константы; статус P3-7c в round-1 отчёте исправлен на fixed | юнит ads-session-id (1) |
| N10 | fixed | `2aad388` — нормализация регистра `to` (`normalizeOrderStatus`, оба регистра; CONFIRMED→accepted); DELIVERED/SERVED удалены (нет в backend pgEnum); `docs/realtime.md` | юнит order-status (9, +5); e2e guest-token + client-order-flow (3) |

Итог раунда 2: **N1–N10 (+9 подпунктов N9) — все fixed, ни один не помечен
«не воспроизведено»** (backend-требования — в `docs/api-contracts.md`
TODO #1–#5 и `docs/security.md`, новых не появилось). Формулировка «0 deferred»
из первоначальной версии этой строки снята: она обобщала объём раунда 2 на
весь аудит. Остатки, найденные ревизией раунда 2 (R3-1…R3-6), закрыты в
раунде 3 — см. `docs/audit-fixes-round3.md`.

## Ручной чек-лист (результаты)

| Пункт | Результат |
|---|---|
| a) логин → удалить `sp_session` → обновить /admin → всё ещё авторизован | ✅ e2e session-expiry:25 (симуляция удаления cookie через `context.clearCookies`) |
| b) вкладка >15 мин → первое действие = transparent-refresh, не login | ✅ симуляция истечения access-cookie (e2e session-expiry) + юниты сессии/interceptors; на SSR refresh не делается (по ТЗ) |
| c) /client/menu?tenant=costroma-grill → клик «Корзина» → тенант сохранён | ✅ e2e tenant-context:11 |
| d) tenant-switch на меню → товары сменились без перезагрузки, корзина изолирована | ✅ e2e tenant-context:24 + tenant-switch (2) |
| e) /platform напрямую → /platform/tenants | ✅ e2e platform-index:10 (+ персонал → /admin, гость → login) |
| f) manager@example.local → настройки read-only | ✅ e2e settings-rbac:11 (+ owner сохраняет — settings-rbac:37) |
| g) админ-заказы → пагинация, >20 заказов | ✅ e2e orders-pagination:9 (26 заказов, 20+6 на страницы) |
| h) `git ls-files \| grep .idea` → пусто | ✅ проверено после N3 |

## Финальная проверка

| Проверка | Результат |
|---|---|
| `npm run lint` | ✅ 0 ошибок |
| `npm run typecheck` | ✅ 0 ошибок (TS strict) |
| `npm test` (unit) | ✅ **269/269** (41 файл; было 206 на baseline — +63) |
| `npm run test:e2e` (mock, 127.0.0.1:3100) | ✅ **43/43** (19 spec; было 33 на baseline — +10) |
| `npm run build` | ✅ Nitro 2.62 MB, PWA precache 82 |
| Новый e2e-набор | session-expiry (2), tenant-context (2), settings-rbac (2), platform-index (3), orders-pagination (1) |

## Замечания

- **CI e2e** осознанно не включён в `ci.yml` (требует mock-сервер + Playwright-браузеры;
  flake-окно dev-режима) — отдельный шаг после стабилизации; quality-job (lint/typecheck/
  unit/build) воспроизводим локально.
- **Cookie не httpOnly** (refresh доступен JS) — ограничение задокументировано в
  `docs/security.md`; полный фикс — httpOnly refresh-cookie через backend/BFF (TODO #3).
- Round-1 отчёт `docs/audit-fixes.md` скорректирован: убрано заявление «0 deferred /
  полный список закрыт», статус 7c исправлен (N9-9), добавлена секция остатков раунда 2.