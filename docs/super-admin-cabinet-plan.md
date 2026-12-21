# План: кабинет суперадмина (платформенная зона)

Статус: **план** (не реализован). Дата: 2026-12-21. Основание: инвентаризация
`frontend/` и `backend/` (агенты explore + чтение кода), контракты
`backend/docs/api-contract.md`, `frontend/docs/api-contracts.md`.

## 0. Цель

Полноценный кабинет для роли `platform_admin` (backend-роль `SUPER_ADMIN`,
единственная платформенная роль; mock-вход `admin@…` → `platform_admin`,
backend-сид `SUPER_ADMIN` в `backend/src/database/seed.ts:840`): управление
тенантами, глобальными списками, настройками, действиями, сквозной
статистикой, аудитом и реклама-кампаниями — всё, что относится к общим
(платформенным) данным. Кабинет = расширенная существующая зона `/platform`
(отдельного role-«суперадмина» не вводим: `SUPER_ADMIN` уже обходит
membership-guard и получает WS-namespace `/platform`).

## 1. Что есть сейчас (инвентаризация)

### 1.1 Frontend — зона `/platform` (6 страниц + layout/sidebar)

| Страница | Экшены | Стор/эндпоинт | Mock | Real |
|---|---|---|---|---|
| `pages/platform/index.vue` — ролевой хаб | нет (редиректы) | `stores/auth` + `utils/auth-redirect` | да | да |
| `pages/platform/login.vue` | вход | `endpoints/auth` | `admin@` → platform_admin | `/auth/login` |
| `pages/platform/tenants/index.vue` — `TenantTable` | только «Открыть» | `platformApi.listTenants` | да (`data/tenants.ts`, 2 тенанта) | `GET /platform/tenants?pageSize=100` |
| `pages/platform/tenants/[id].vue` — карточка | смена статуса (active/suspended/archived), смена тарифа (`PlanSelector`) | `platformApi.setTenantStatus/changePlan`, `useSubscription` | да | `PATCH .../status`, `PATCH .../plan` |
| `pages/platform/billing/subscriptions.vue` | **нет** (read-only) | `paymentsApi.listPlans/listSubscriptions` | да | `GET /platform/subscriptions` |
| `pages/platform/ads/global-campaigns.vue` | **нет** (read-only) | `adsApi.list({scope:'platform'})` | да (1 кампания) | `GET /platform/ads` |
| `pages/platform/analytics/platform-dashboard.vue` | нет | `analyticsApi.platformDashboard` | да (`platformMetrics()`) | `GET /platform/analytics` + MRR из подписок, churn=0 |
| `pages/platform/audit/logs.vue` | нет (read-only) | `platformApi.listAuditLogs` | **статические 5 записей** внутри репозитория | `GET /platform/audit?limit=100` |

Layout: `layouts/platform.vue`, `components/layout/PlatformSidebar.vue`
(testid `platform-sidebar`, `platform-nav-*`); доменные компоненты
`components/domain/platform/{TenantTable,AuditLogTable,PlanSelector}.vue`.
RBAC: `middleware/rbac.ts` + `definePageMeta({rbac:['platform_admin']})` на
всех 6 страницах; права `utils/permissions.ts:41-49` (`platform:tenants|billing|ads|analytics|audit`).
Тесты: e2e `platform-index`, `platform-redirect`, `platform-tenant-flow`,
`rbac-client-blocked`; unit — permissions/auth-redirect/mock-roles/mappers.
Экшены смены статуса/плана на `[id].vue` e2e **не покрыты**.

### 1.2 Backend — платформенные эндпоинты (все `@Roles('SUPER_ADMIN')`)

| Метод + путь | Что делает |
|---|---|
| `GET /platform/tenants` | список + пагинация + живая статистика 30д (`ordersCount30d`, `revenue30d`) |
| `GET /platform/tenants/:id` | карточка тенанта |
| `POST /platform/tenants` | создание + опциональный owner (временный пароль), провижининг схемы, outbox `tenant.created` |
| `PATCH /platform/tenants/:id/status` | ACTIVE / SUSPENDED / CANCELLED |
| `PATCH /platform/tenants/:id/plan` | смена плана + upsert subscriptions + outbox `subscription.changed` |
| `GET /platform/audit` | журнал `?tenantId=`, `?limit=` (≤200) |
| `GET /platform/subscriptions` | список подписок с joined slug/name |
| `GET /platform/analytics` | история заказов 7д по каждому тенанту (не агрегат) |
| `GET/POST /platform/ads`, `PUT /platform/ads/:id`, `POST /platform/ads/:id/creatives` | CRUD-минимум кампаний (глобальные `tenantId=null` и тенантные) |

Public-схема: `tenants`, `users` (CHECK SUPER_ADMIN ⇔ tenant_id NULL),
`subscriptions`, `invoices` (**таблица есть, эндпоинтов нет**),
`ad_campaigns/ad_creatives/ad_impressions/ad_clicks`,
`notification_templates` (CRUD через API нет), `audit_logs`, `outbox_events` и др.
Realtime: namespace `/platform` (JWT SUPER_ADMIN), глобальные события
`tenant.*`/`subscription.*` → комната `platform`. Тарифы: `PLAN_PRICES`
захардкожены (`tenants.service.ts:25`): FREE 0, BASIC 990₽, BUSINESS 2490₽, PREMIUM 4990₽.

## 2. Пробелы (что не хватает кабинету)

**A. Тенанты**
1. Создание тенанта: backend `POST /platform/tenants` **есть**, frontend — **нет** (ни формы, ни экшена).
2. Редактирование имени/контактов/слага тенанта: backend **нет** (PATCH только status/plan).
3. Удаление/депровижининг схемы: **нет** нигде (archived ≠ удаление).
4. Настройки тенанта из платформы: backend `PATCH /tenant/settings` требует TENANT_OWNER/MANAGER → SUPER_ADMIN отсекается; frontend платформенного редактирования нет.
5. Статус `pending`: кнопка не offered (только active/suspended/archived).

**B. Глобальные списки**
6. Кросс-тенантные пользователи/персонал: **нет** (`/platform/users|staff` отсутствует; owner создаётся только при создании тенанта).
7. Подписки: только чтение; нет жизненного цикла (invoices не читаются/не пишутся через API, нет смены статуса/продления/возврата, нет биллинг-джобов).
8. `notification_templates`: таблица есть, платформенного CRUD **нет**.
9. Ads: нет delete кампаний/креативов; frontend-страница read-only (нет создания/паузы); нет платформенной агрегации показов/кликов/CTR.

**C. Настройки платформы**
10. Глобальные настройки платформы (валюта, фича-флаги, тарифы как управляемые сущности): **нет** (тарифы — константы; mock-планы `starter/growth/pro` расходятся с backend `FREE/BASIC/BUSINESS/PREMIUM`).

**D. Статистика**
11. Агрегаты платформы (суммарная выручка/заказы, MRR, распределение по тарифам, топ-тенанты, churn): backend **нет** (только per-tenant 7д история и per-tenant 30д в списке); frontend churn=0 в real, графики/динамик нет, drill-down нет.

**E. Аудит**
12. Фильтры (actor/action/entity/дата), пагинация offset, экспорт: **нет**; mock — статика 5 записей; real-маппинг `actorEmail` отсутствует.

**F. Система/безопасность**
13. Impersonation (вход как tenant): **нет** нигде.
14. Health/metrics-страница: backend ops-health `/health/live|ready` есть (вне `/api`), Prometheus-метрик нет; frontend-страницы нет.
15. Миграции через API: нет (только npm-скрипты/раннер).

**Наблюдения (не блокирующие):** `GET /platform/tenants` и `/platform/analytics`
делают O(n) fan-out по тенантам; `changePlan` на фронте ищет id тенанта сканом
списка `pageSize=100` (хрупко); `docs/multi-tenancy.md` упоминает
`tenant_schemas`/`analytics_daily`, которых в схеме нет (расхождение с фактом).

## 3. Решения

1. **Роль**: суперадмин = существующий `platform_admin`/`SUPER_ADMIN`. Новая роль не нужна; кабинет = расширенная зона `/platform`.
2. **Mock-first**: любое изменение API зеркалится в mock-слой (правило 6); e2e живут в mock/offline. Бэкенд-пробелы — отдельные задачи в репозитории `backend` (гейты: lint/typecheck/unit/arch + e2e при инфраструктуре).
3. **Единый enum тарифов**: привести frontend к backend-ному `FREE/BASIC/BUSINESS/PREMIUM` (типы, mock-данные, `PlanSelector`, `payments`-эндпоинт, тесты). Мок-план `starter/growth/pro` — легаси-расхождение.
4. **Контракты до кода**: новые/изменённые эндпоинты сначала фиксируются в `backend/docs/api-contract.md` + `frontend/docs/api-contracts.md` + `frontend-contract-sync.md`, затем реализация (фронт может идти mock-first по зафиксированному контракту).
5. **Impersonation** — security-чувствительно (аудит, короткий TTL, только для OWNER/MANAGER, запись в audit_logs): требует явного одобрения, фаза 4.
6. **Realtime-скоуп `platform`** уже реализован (stores/realtime, plugin) — использовать для живой ленты платформы (фаза 4).

## 4. Задачи

Формат: **F-SA{n}** — frontend (этот репозиторий), **B-SA{n}** — backend
(репозиторий `backend`, отдельными задача-коммитами). Порядок фаз ниже.

### Фаза 1 — Тенанты (backend готов, только frontend)

- **F-SA1. Создание тенанта**: форма на `/platform/tenants` (имя, slug с
  валидацией, план, опциональный owner: имя/email/временный пароль),
  `POST /platform/tenants` + mock-паритет (создание в mock-данных, аудит-запись
  `tenant.created`, статус `active` — backend default ACTIVE), testids
  `tenant-create-*`, unit+e2e. Backend: готов (`POST /platform/tenants`).
- **F-SA2. Карточка тенанта — полнота**: кнопка статуса `pending`, явный
  аудит-след при смене статуса/плана (тост + запись), fix: смена тарифа
  отражается в `tenant.planId` карточки; устранение хрупкого
  `findTenantIdBySlug` (backend должен отдавать id в подписке — см. B-SA2).
- **F-SA3. Единый enum тарифов**: `FREE/BASIC/BUSINESS/PREMIUM` в
  `types/domains/payments.ts`, mock `paymentRepository.plans` (цены из
  backend `PLAN_PRICES`), `PlanSelector`, `payments.ts`-эндпоинт, тесты.

### Фаза 2 — Глобальные списки и настройки (нужен backend)

- **B-SA1. `/platform/users`**: список пользователей всех тенантов + смена
  роли/статуса, создание owner-пользователя для существующего тенанта,
  приглашение персонала (кросс-тенантно). Контракт → фронт **F-SA4** (страница
  «Пользователи»: фильтры по тенанту/роли, экшены). Backend — готов (B-SA1);
  фронт — готов (F-SA4: страница `/platform/users`, mock-паритет, тесты).
- **B-SA2. Подписки/invoices**: чтение invoices через API, смена статуса
  подписки, продление (`current_period_end`/`next_billing_at`), отдача
  `tenantId` в подписке (для F-SA2). Фронт **F-SA5** (страница подписок:
  экшены продлить/отменить/возврат, invoices-таблица). Backend — готов (B-SA2);
  фронт — готов (F-SA5: экшены продлить/отменить/восстановить, invoices-таблица
  с фильтрами tenantId/status, mock-паритет + аудит, тесты).
- **B-SA3. Глобальные настройки платформы**: таблица `platform_settings` +
  CRUD через API (валюта, фича-флаги, тарифы как сущности вместо
  константы). Backend — готов (B-SA3); фронт — готов (F-SA6: страница
  `/platform/settings` — список key-value, типизированные редакторы валюты/цен/
  флагов с клиент-валидацией по реестру, удаление + аудит setting.*, mock-паритет).
- **B-SA4. Ads delete + агрегаты**: DELETE кампаний/креативов, платформенная
  статистика показов/кликов/CTR по кампаниям. Фронт **F-SA7** (страница
  кампаний: создание/пауза/удаление + CTR-колонки; мок мутаций).
  Backend — готов (B-SA4); фронт — готов (F-SA7: создание/пауза/удаление на
  `/platform/ads/global-campaigns`, CTR из `GET /platform/ads/stats`, аудит
  `campaign.deleted` в mock, mock-паритет; delete-креативов не зеркалим —
  UI-потребителя нет).
- **F-SA8. Notification templates**: платформенный CRUD шаблонов уведомлений
  (B-SA4′). Backend — готов (B-SA4′: `GET/POST/PATCH/DELETE
  /platform/notification-templates`, аудит `template.*`, e2e); фронт — готов
  (F-SA8: страница `/platform/templates` — список/создание/правка/деактивация/
  удаление, mock-паритет с сидом `seed.ts`, тесты).

### Фаза 3 — Статистика и аудит

- **B-SA5. Агрегированная статистика платформы**: эндпоинт суммарных метрик
  (выручка/заказы за период, MRR, тенанты по тарифам, топ-тенанты, churn) +
  динамика по дням; решить O(n) fan-out (агрегат-запрос вместо скана).
  Фронт **F-SA9**: дашборд — графики/динамика, drill-down по тенанту из
  метрик, fix churn=0.
- **B-SA6. Аудит — фильтры/пагинация**: `?userId=`, `?action=`, `?entityType=`,
  `?from/to`, offset-пагинация, экспорт. Фронт **F-SA10**: фильтры/поиск/
  пагинация на странице аудита; mock из `data/audit.ts` (вместо статики в
  репозитории), real-маппинг `actorEmail`.

### Фаза 4 — Система и безопасность (по одобрению)

- **F-SA11. Health/системная страница**: frontend-страница + mock; backend —
  exposition Prometheus-метрик (заявленный стек) либо проброс ops-health.
- **F-SA12. Impersonation (login-as tenant)**: backend — токен от имени
  TENANT_OWNER/MANAGER, короткий TTL, аудит; frontend — кнопка на карточке
  тенанта + переход в tenant-зону.Security-ревью отдельно.
- **F-SA13. Живая лента платформы**: потребление WS-namespace `/platform`
  (`tenant.*`, `subscription.*`) — обновление списка/дашборда без poll.

### Backend-задачи (репозиторий `backend`, вне этого плана-коммита)

B-SA1 users, B-SA2 subscriptions/invoices, B-SA3 platform_settings,
B-SA4 ads delete+агрегаты, B-SA5 агрегатная статистика, B-SA6 аудит-фильтры,
(опц.) B-SA7 impersonation, B-SA8 Prometheus. Каждая — conventional commit +
гейты backend (lint/typecheck/unit/arch, e2e при инфраструктуре).

## 5. Порядок выполнения (рекомендация)

1. **Фаза 1 сразу** (backend готов): F-SA1 → F-SA3 → F-SA2.
2. Параллельно в backend: B-SA1, B-SA2 (контракты first), затем F-SA4/F-SA5.
3. Фазы 2–4 по одобрению скоупа; F-SA12 (impersonation) — только после
   явного решения.

## 6. Гейты и CI

- Frontend на каждую задачу: `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`; после push — зелёный GitHub Actions (workflow `ci.yml`: checks + e2e- job).
- Backend на каждую задачу: lint/typecheck/unit/arch (+e2e с PostgreSQL/Redis в CI).
- Красный CI = задача не закрыта.

## 7. Документация (обновить по мере задач)

- `frontend/docs/api-contracts.md` — новые эндпоинты (users, invoices,
  settings, ads delete, агрегаты, аудит-фильтры), enum тарифов.
- `frontend/docs/rbac.md` — права platform_admin (новые разделы кабинета).
- `frontend/docs/mock-data.md` — mock-паритет (создание тенанта, аудит из data, тарифы).
- `backend/docs/api-contract.md` + `frontend-contract-sync.md` — контракты B-SA*.
- `frontend/docs/realtime.md` — лента платформы (F-SA13).

## 8. Риски

- O(n) fan-out бэкенд-списков — при росте тенантов дашборд деградирует (B-SA5).
- Расхождение mock-планов с backend-enum — до F-SA3 e2e-сценарии тарифов расходятся с real.
- `changePlan` без id тенанта — хрупкий скан списка (fix в F-SA2/B-SA2).
- Impersonation — риск утечки прав; только с аудитом и TTL.