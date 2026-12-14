# Audit fixes — итоговый отчёт (раунд 1)

Дата: 2026-12-14. Репозиторий: `frontend` (Shawarma Platform, Nuxt 4).
Пункты P0–P3 первого раунда закрыты в объёме этого отчёта; часть полировки
выпала и была закрыта во ВТОРОМ раунде (см. секцию «Остатки, закрытые во
втором раунде» и `docs/audit-fixes-round2.md`). Порядок: baseline → P0 → P1 → P2 → P3;
e2e прогонялся после каждого блока и в конце.

## Маппинг нумерации P3

Исходный список аудита в репозитории отсутствует — нумерация P3-1…P3-7
зафиксирована по фактическим пунктам (см. `docs/audit-baseline.md`):
P3-1 ролевой редирект входа, P3-2 promo/my-home-3d, P3-3 админ-настройки,
P3-4 гигиена репозитория (CI/gitignore/README), P3-5 api-contracts,
P3-6 юнит-тесты, P3-7 полировка (7a промокоды, 7b lineId, 7c adSessionId).

## Таблица: ID → статус → коммит → тесты

| ID | Статус | Коммит | Тесты |
|---|---|---|---|
| P0-1 | fixed | `b95ec1a` — per-tenant корзина + переключение при смене тенанта | e2e tenant-switch (2) |
| P0-2 | fixed | `c2dd12f` — админ-зона не переопределяет тенант `?tenant=` для персонала | e2e tenant-switch (2) |
| P0-3 | fixed | `edf201f` — невалидный tenant-slug не попадает в `X-Tenant-Slug` | юнит tenant.spec |
| P0-4 | fixed | `42b7291` — split cookie `sp_session`/`sp_refresh` + `docs/security.md` | юнит cookies/http; backend-часть → TODO #3 |
| P0-5 | fixed | `770edc3` — PWA без кэша menu-API и без `navigateFallback` | README «Офлайн-поведение»; кастомный SW отложен |
| P0-6 | fixed | `77a421d` — «Мои заказы» через локальный реестр | юнит my-orders-registry; backend `GET /orders/my` → TODO #1 |
| P1-1 | fixed | `b3db250` — гостевой токен из `?token=`, очистка URL | юнит (4) + e2e guest-token |
| P1-2 | fixed | `fe1604a` — useOrderStatus строго по id | юнит (4) |
| P1-3 | fixed | `ca1d6d0` — useOrders.updateStatus с version | юнит (2) |
| P1-4 | fixed | `8a1dd9a` — Idempotency-Key один раз на попытку | юнит checkout-idempotency (6) |
| P1-5 | fixed | `700c475` — hydration-guard на 7 формах | e2e early-submit (3) |
| P1-6 | fixed | `4db963f` — retry на error.vue ведёт на главную | e2e error-retry |
| P1-7 | fixed | `fcc4159` — скелетон админ-деталей по loading | — (визуально) |
| P1-8 | fixed | `8fb50f9` — «Товар» в notFound, tenantSlug в стоп-листе | юнит (2) |
| P1-9 | fixed | `c1a5059` — реклама per-slot, дедуп, IntersectionObserver | юнит (12) + e2e ads-tracking (2) |
| P1-10 | fixed | `1850ba1` — adsApi.list tenant-скоуп требует tenantSlug | юнит ads-list-tenant (3) |
| P2-1 | fixed | `49e9371` — витрина на SSR через useAsyncData | curl SSR + e2e |
| P2-2 | fixed | `08b5b9f` — MaybeRefOrGetter + reset-плагин | юнит (3) |
| P2-3 | fixed | `1278025` — кэш GET /menu TTL 30s + дедуп | юнит menu-cache (6) |
| P2-4 | fixed | `2f3a686` — анти-FOUC theme/branding в SSR | curl SSR |
| P2-5 | fixed | `8542b0c` — timeout/X-Request-ID/apiFetchList + пагинация | юнит http (7) + orders-pagination |
| P2-6 | fixed | `e5601a5` — currentHostname дедуп | юнит tenant.spec |
| P3-1 | fixed | `cd5d83d` — ролевой редирект входа персонала | юнит auth-redirect (6) + e2e platform-redirect (3) |
| P3-2 | fixed | `83a4845` — `/promo/my-home-3d` + валидные targetUrl | e2e promo-page (3) |
| P3-3 | fixed | `119eb24` — админ-настройки (branding/hours/zones/contacts) | юнит tenant-settings (14) + e2e admin-settings (2); backend PATCH → TODO #5 |
| P3-4 | fixed | `2d09a7b` — .gitignore(.idea), CI workflow, README | CI lint/typecheck/vitest/e2e |
| P3-5 | fixed | `21e435c` — api-contracts.md из фактического кода | — (документация) |
| P3-6 | fixed | `dd44481` — юнит mappers/interceptors/http (+52) | mappers (36), interceptors (10), http-headers (6) |
| P3-7a | fixed | `e64f7ad` — PROMO_RATES в orderRepository | юнит order-repository-promo (2) |
| P3-7b | fixed | `bb627f2` — lineId safeUUID, reconcileLineIds удалён | юнит cart.spec (+1) |
| P3-7c | fixed (round 2) | N9-9: SSR-ветка adSessionId — safeUUID() per-call (коммит см. docs/audit-fixes-round2.md) | юнит ads-session-id (1) |
| rbac e2e | добавлено | `7ea9dec` — client/platform_admin → 403 на /admin | e2e rbac-client-blocked (2) |

Итог раунда 1 (как зафиксировано на момент `3ffe0af`): **31 fixed в объёме
проверенных пунктов раунда**. Заявления «полный список закрыт / 0 deferred»
были неверны: часть полировки P3 выпала из объёма, а статус 7c был помечен
«не воспроизведено» ошибочно (проблема была в ОБЩЕЙ константе `'ssr-fallback'`).
Оба факта исправлены во втором раунде — см. секцию ниже и
`docs/audit-fixes-round2.md`. Остатки, найденные уже ревизией раунда 2
(R3-1…R3-6), закрыты в третьем раунде — см. `docs/audit-fixes-round3.md`.

## Остатки, закрытые во втором раунде

Полный список N1–N10 (+9 подпунктов N9) → коммиты → тесты: `docs/audit-fixes-round2.md`.
Ключевые остатки раунда 1, закрытые здесь:

| Остаток | Коммит раунда 2 |
|---|---|
| P3-7c adSessionId: SSR-ветка — общая константа `'ssr-fallback'` (склеивала sessionId всех SSR-гостей) | `dbd8cfe` (N9-9) — safeUUID() per-call |
| P3-7 полировка: toCents float, кэш форматтеров, toast-counter, mock me(), модификаторы без id, console.*, мёртвый $api, MyHome3DTeaser-снимок | `b75484d`…`5d40ff9` (N9-1…N9-8) |
| P3-4 гигиена: .idea всё ещё в git-индексе; CI без build-джобы | `88e0aaa` (N3), `66f07b2` (N8) |
| P2-2 добивка: реактивный tenantSlug не везде; tenant-reset неполный | `107ce26` (N4) |
| Регрессия раунда 1: истечение sp_session роняло сессию (refresh был мёртв) | `910f70a` (N1) |
| RBAC настроек: manager редактировал всё | `3322be6` (N7) |
| Пагинация заказов админки + retry-политика http | `66f07b2` (N8) |
| /platform 404 при прямом открытии | `5b11a12` (N6) |

## Финальная проверка

| Проверка | Результат |
|---|---|
| `npm run lint` | ✅ 0 ошибок |
| `npm run typecheck` | ✅ 0 ошибок (TS strict) |
| `npx vitest run` | ✅ **199 passed** (цель ≥85 — превышена вдвое) |
| `npx playwright test` (mock) | ✅ **33/33 passed** (18.3s) |
| `npm run build` | ✅ Nitro build 2.26 MB |
| `nuxt preview` + curl SSR-меню | ✅ см. ниже |

E2E-покрытие (15 spec): client-order-flow, client-auth, admin-menu-flow,
queue-flow, platform-tenant-flow, tenant-switch, guest-token, early-submit,
error-retry, ads-tracking, platform-redirect, promo-page, admin-settings,
rbac-client-blocked.

## Backend-требования (не frontend-дефициты)

- TODO #1: `GET /tenant/orders/my` (список заказов клиента).
- TODO #2: уважение `Idempotency-Key` на `POST /orders`.
- TODO #3: refresh-token rotation + httpOnly cookie (BFF), см. `docs/security.md`.
- TODO #4: гостевой трекинг — реализован на frontend, ждёт backend-поддержки `?token=`.
- TODO #5: полный `PATCH /tenant/settings` (потери полей задокументированы).