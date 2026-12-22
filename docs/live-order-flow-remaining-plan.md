# Детальный план реализации: остаток после живого аудита заказа

Дата: 2026-12-22. Состояние на момент составления: `frontend` HEAD `eafb0f5`,
`backend` HEAD `50c01d8`; оба дерева чистых (`git status`).
Документ дополняет `docs/live-order-flow-audit.md` (находки F1–F6, C1–C12,
задачи F1–F11 / B1–B8) и **уточняет фактический статус**: часть задач уже
закрыта параллельными коммитами, ниже — пошаговый план только по открытым.

## 0. Сверка статуса (не переделывать!)

| ID | Статус | Коммит / факт |
|---|---|---|
| F1 (422 минимальной суммы) | **DONE** | `6300af3` — `minOrderError`, `checkoutErrorText`, предпроверка в `useCheckout.ts`, mock-паритет `orderRepository.ts:85` |
| F2 (403-рокунд гостевого detail) | **DONE** | `631a284` — `ordersApi.getById` запрашивает сразу с `?token=` (`endpoints/orders.ts:98-126`), `tokenOpts` в `client/orders/[id].vue:119-121` |
| F3/F4 (геолокация висит) | **DONE** | `8b88d6a` (ошибка видна), `c622719` (permissions pre-check + watchdog + автостоп), `useCourierLocation.ts:41,114,120-125,172-207` |
| F5 (`/tenant-required` 403) | **DONE** | `e1c76f8` — ролевой гейт, `pages/tenant-required.vue:16,53` |
| F6 (оценка до COMPLETED) | **DONE** | `e1c76f8` — `canRateOrder`, `pages/client/orders/[id].vue:41-42`, `useOrderStatus.ts:59` |
| F7 (ошибки accept/advance) | **DONE** | `e24f51c` |
| F8 (watchdog/permissions) | **DONE** | `c622719` |
| F11 (ack позиции, фронт) | **DONE (фронт)** | `a4a01a0` — `waitForCourierLocationAck`, `useCourierLocation.ts:144-154`; **бэкенд ack ещё НЕ шлёт** → см. B9 |
| C2/B7 (ownership статуса) | **DONE** | `9ebf42b` (S8) — `delivery.controller.ts:44-58` передаёт `actor`, `delivery.service.ts:384-394` сверяет `couriers.userId` |
| **B1** (профиль приглашённого курьера) | **OPEN** | `staff.service.ts:139-158` создаёт только `public.users` |
| **B2** (500 на `:id`) | **OPEN** | `delivery.controller.ts:140,162,173,49,38` — `@Param('id') id: string` без zodPipe |
| **B3** (`customerName`) | **OPEN / требует решения** | `customer-name.ts` first-write-wins, `orders.service.ts:206` vs `:807` |
| **B4** (пагинация ленты курьера) | **OPEN** | `delivery.service.ts:156` `.limit(100)`, нет `page/pageSize/status` |
| **B6 / C1** (отмена не закрывает доставку) | **OPEN (частично)** | `cancelOrder` закрывает только `WAITING` (`orders.service.ts:545-548`), `cancelByCustomer` (`:641-658`) не трогает `deliveryOrders` вообще |
| **B8 / C4,C7,C9** (смена, orderNumber, CRUD курьеров) | **OPEN** | `POST /courier/status` нет; `DeliveryResponse` (`delivery.service.ts:21-49`) без `orderNumber`; /courier/* только read + rating |
| **B9 / C6** (backend ack) | **OPEN** | `staff.gateway.ts:45-78` пустой `catch`, нет `courier:location:ack` |
| **F9, F10** (UI смены, группировка/заработок) | **OPEN** | зависят от B8/B4 |
| **C10, C11, C12** | **OPEN** | доки (5 с vs ≥10 с), маршрут, уведомление о задании |

---

## 1. Общие правила исполнения (каждый пункт)

- Один задача-коммит (conventional commits), без scope creep.
- Backend: валидация **только** `zodPipe`; все запросы к tenant-таблицам —
  через `withTenantTx(tenantId, …)`; идемпотентные миграции по конвенции runner
  (`backend/src/database/migrations/{public,tenant}`); аудит мутаций.
- Frontend: любое изменение API **зеркалится в mock** (`app/services/mock/*`) —
  e2e живут в mock без backend и внешних сетей; сохранить существующие `data-testid`.
- Контракт: при изменении/public-поля обновить `backend/docs/api-contract.md`,
  `backend/docs/frontend-contract-sync.md`, `frontend/docs/api-contracts.md`
  и e2e. Публичные роуты не переименовывать.
- Гейты: frontend `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`
  (e2e строго на изолированном mock-сервере: `$env:NUXT_PUBLIC_ENABLE_MOCKS='true'; npm run dev -- --host`,
  иначе `reuseExistingServer` переиспользует real-сервер и прогон падает);
  backend `lint`, `typecheck`, `test` (unit), `test:arch`, при инфраструктуре `test:e2e`.
  После push — дождаться зелёного GitHub Actions. TS strict без `any`/`ts-ignore`;
  UI-тексты на русском, токены/классы, `useTheme`, a11y.

---

## 2. B1 — Профиль курьера при приглашении (P0)

**Проблема:** `POST /tenant/staff/accept` (`staff.service.ts:139-158`) вставляет
строку в `public.users` с `role='COURIER'`, но не создаёт строку в tenant-таблице
`couriers` (`backend/src/database/schema/tenant/couriers.ts:5-18`). Далее
`requireCourierId()` (`delivery.controller.ts:186-199`) ищет `couriers.userId`
и бросает 404 «Профиль курьера не зарегистрирован в точке» на всех `/courier/*`.
То же при `PATCH /tenant/staff/:id/role` → `COURIER` (`staff.service.ts:161-174`).

**Шаги:**
1. В `staff.service.ts` после успешного `insert(users)` (строка 156) в `accept()`:
   - если `created.role === 'COURIER'` → вызвать новый приватный метод
     `ensureCourierProfile(tenantId, created.id, created.name, created.phone)`;
   - в `changeRole()` после `update(users)` (строка 172): если `role === 'COURIER'`
     → тот же вызов (идемпотентно).
2. `ensureCourierProfile(tenantId, userId, name, phone)`:
   - внутри `withTenantTx(tenantId, async (tx) => { … })`:
     `SELECT id FROM couriers WHERE tenant_id = $tenantId AND user_id = $userId AND deleted_at IS NULL LIMIT 1`;
     если строки нет — `INSERT INTO couriers (tenant_id, user_id, name, phone, status)
      VALUES (..., 'AVAILABLE') RETURNING id`;
     при наличии — ничего не менять (идемпотентность при повторном вызове/ребрике).
   - `withTenantTx` уже выставляет `SET LOCAL search_path` и таймауты
     (`backend/src/database/with-tenant-tx.ts:39-82`) — не обходить его напрямую.
3. Backfill уже приглашённых курьеров: новая идемпотентная миграция в
   `backend/src/database/migrations/tenant/` по конвенции runner (номер.next):
   для каждой tenant-схемы вставить в `couriers` строки для `public.users`
   с `role='COURIER'`, `tenant_id = <schema tenant>`, у которых нет профиля
   (`NOT EXISTS (SELECT 1 FROM couriers c WHERE c.user_id = u.id)`).
   Использовать `name`, `phone` из `public.users`, `status='AVAILABLE'`.
4. Тесты:
   - unit: `test/unit/...` для `ensureCourierProfile` (создаёт один раз, повтор не дублирует,
     не трогает профиль с `deleted_at`);
   - e2e `test/e2e/courier-delivery.e2e-spec.ts` или новый `staff-courier-invite.e2e-spec.ts`:
     `owner → invite(COURIER) → accept → login → GET /courier/delivery = 200`,
     `changeRole → COURIER → GET /courier/delivery = 200`;
   - проверить `npm run db:migrate` дважды на одной БД (идемпотентность).
5. Документация: `backend/docs/api-contract.md` (раздел «Курьер» — профиль создаётся
   автоматически), `backend/docs/frontend-contract-sync.md`.

## 3. B2 — Валидация `:id` в курьерских роутах (P1)

**Проблема:** `GET /courier/delivery/undefined` → 500 (невалидный UUID долетает
до Drizzle/Postgres). Повторяется на всех `:id` в `CourierController` и
`DeliveryController`.

**Шаги:**
1. Экспортировать `uuidParamSchema = z.string().uuid()` из
   `backend/src/modules/delivery/dto/delivery.dto.ts` (или импортировать общий
   из `src/common/dto`, если появится; сейчас локальные копии есть в
   `tenants/dto/tenants.dto.ts:58`, `orders/dto/orders.dto.ts`, и др.).
2. В `delivery.controller.ts` заменить `@Param('id') id: string` на
   `@Param('id', zodPipe({ param: uuidParamSchema })) id: string` в:
   - `DeliveryController`: `@Post(':id/assign')` (:38), `@Patch(':id/status')` (:49);
   - `CourierController`: `@Get('delivery/:id')` (:140), `@Post('delivery/:id/accept')` (:162),
     `@Post('delivery/:id/location')` (:173).
3. Ожидаемый ответ при не-UUID: `422 VALIDATION_ERROR` с `details.issues[].path = ['id']`
   (формат `zodPipe`), а не 500. Никаких изменений бизнес-логики.
4. Тесты: e2e-кейс `GET /courier/delivery/undefined → 422`, `POST .../not-a-uuid/accept → 422`;
   регрессия валидных UUID.

## 4. B3 — `customerName`: единый источник при создании и чтении (P0, решение)

**Диагноз по коду:**
- `orders.service.ts:206` при создании гостя делает
  `INSERT INTO customers ... name = resolveCustomerNameForInsert(dto.customerName)`
  (`customer-name.ts:22-25`) с `ON CONFLICT DO NOTHING` — имя фиксируется **при первой
  записи** клиента по телефону.
- `orders.service.ts:807` в `toOrderResponse()` отдаёт
  `customerName: opts.customer?.name ?? null` (из карточки `customers`).
- `POST /orders` возвращает `toOrderResponse` **внутри create после `fetchCustomer`**
  (проверить в `createOrder`), тогда как в живом прогоне create вернул «Тестовый Клиент»,
  а detail/админка/курьер — «Иван»: значит, в create ответ собирался из `dto.customerName`,
  а в detail — из уже существующей карточки `customers` с именем «Иван» (сид/прошлый заказ).

**Решение (нужно подтвердить продуктово):**
- **Вариант А (рекомендуемый, контрактно-консистентный):** заказ хранит имя,
  указанное в этом заказе (`orders.customerName` или `order_items`-аналог),
  и **все** ответы — create, detail, админка, курьер — возвращают одно и то же
  имя из заказа; карточка `customers.name` остаётся стабильной для CRM (first-write-wins).
  Плюс: имя из конкретного заказа не «перескакивает» при правке карточки.
- **Вариант Б (минимальный):** create тоже возвращает `customers.name` после
  `fetchCustomer`; тогда все ответы совпадают, но введённое при заказе имя
  игнорируется, если карточка уже существует. Требует явного UX-решения
  («мы используем имя из вашей карточке»).

**Шаги для варианта А:**
1. Проверить схему `orders` (`backend/src/database/schema/tenant/orders.ts`):
   добавить колонку `customer_name varchar(200)` при необходимости;
   идемпотентная миграция `ALTER TABLE ... ADD COLUMN IF NOT EXISTS customer_name varchar(200)`.
2. В `createOrder` (`orders.service.ts:~206-293`) при `insert(orders)` писать
   `customerName: resolveCustomerNameForInsert(dto.customerName)`.
3. В `toOrderResponse` (:807) брать `updated.customerName` (fallback на `customer?.name`).
4. Проверить `DeliveryResponse.customerName` (`delivery.service.ts:30`) — при
   сборке ответа брать имя из `orders.customerName` (JOIN), а не из `customers`.
5. Тесты: e2e «создать заказ с именем X при существующем клиенте Y → create/detail/админка/курьер
   везде X»; unit на `toOrderResponse`.

## 5. B4 — Пагинация и фильтры ленты курьера + сортировка очереди (P1)

**Проблема:** `delivery.service.ts:141-156` `listDeliveries(tenantId, filter?)` жёстко
`.limit(100)`, без `page/pageSize/status`; в живом прогоне курьер получил 41 задачу
одновременно, очередь кухни забита старыми сид-заказами.

**Backend (`GET /courier/delivery` и `GET /tenant/delivery`):**
1. В `delivery.dto.ts` добавить `courierDeliveryQuerySchema`:
   `paginationQuerySchema.merge(z.object({ status: z.enum(['WAITING','ASSIGNED','PICKED_UP','DELIVERING','DELIVERED','CANCELLED']).optional() }))`.
   Ре использовать `paginationQuerySchema` (`src/common/dto/pagination.dto.ts:4-11`:
   `page ≥ 1`, `pageSize 1..100 default 20`, `sort: 'createdAt:desc'`).
2. `listDeliveries(tenantId, filter?)` → добавить `page`, `pageSize`, `sort`:
   - `SELECT count(*) … WHERE <те же условия>`;
   - `.orderBy(desc(deliveryOrders.createdAt))` (при `sort=createdAt:asc` — `asc`);
   - `.limit(pageSize).offset((page-1)*pageSize)` вместо `.limit(100)`;
   - возвращать `{ data: rows, meta: pageMeta(page, pageSize, total) }` для
     пагинируемых эндпоинтов. **Важно:** не ломать существующих потребителей
     `GET /tenant/delivery` (ожидают `{data: DeliveryResponse[]}`) — добавить
     отдельный флаг/новый путь либо аккуратно обновить все вызовы + контракты
     (выбрать при реализации, зафиксировать в `frontend-contract-sync.md`).
3. Отсортировать очередь кухни (`GET /tenant/queue`) по `createdAt desc`
   и/или вынести активные новые заказы наверх (B5).

**Frontend (зеркало, по образцу `ordersApi.listPage`):**
1. `app/services/api/endpoints/courier.ts`: `listTasks(tenantSlug, params?: {page,pageSize,status})`
   → `apiFetchList<BackendDeliveryRow[]>('/courier/delivery', { tenantSlug, query })`,
   вернуть `{ items, meta }` (нормализация `totalPages`, как в `orders.ts:85-91`).
2. `app/stores/courier.ts`: состояние `page`, `pageSize`, `meta`, `statusFilter`;
   `loadTasks()` → `loadPage()`.
3. `app/pages/courier/index.vue`: табы/фильтр «Активные / История» + `<AppPagination>`
   (по образцу `app/pages/admin/orders/index.vue`), `data-testid` для новых контролов.
4. `app/services/mock/repositories/courierRepository.ts`: `listPage()` с тем же
   контрактом и фильтром; `tests/unit/services/mock-courier.spec.ts` расширить
   (page=2, pageSize, status filter, total).
5. E2E: новый `tests/e2e/courier-pagination.spec.ts` (2 страницы, фильтр, сохранение
   после accept/reload).

## 6. B6 / C1 — Отмена заказа закрывает доставку (P0, продуктовое решение)

**Проблема:** `cancelByCustomer` (`orders.service.ts:641-658`) закрывает очередь,
но **не трогает `deliveryOrders`**; `cancelOrder` (:545-548) закрывает только
`WAITING`. Отменённый заказ остаётся в ленте курьера и доступен к accept;
курьер не получает события об отмене.

**Продуктовое решение (блокирует реализацию):** разрешить ли отмену после
`ASSIGNED/PICKED_UP/DELIVERING`?
- **Вариант А (рекомендуемый):** разрешить в окне `assertCancellable`, при этом
  в той же транзакции переводить доставку в `CANCELLED` (из любого активного
  статуса), снимать `couriers.currentOrderId` и возвращать курьера в `AVAILABLE`,
  писать outbox `delivery.status_changed` (курьерский `/staff` подписан на
  `tenant:{tenantId}`, лента перезагрузится).
- **Вариант Б:** запретить отмену после accept (только `WAITING`), тогда
  `cancelByCustomer` закрывает только `WAITING` — минимальная правка, надо
  обновить `assertCancellable` и UI-подсказку.

**Шаги (вариант А):**
1. В `cancelOrder` (:545-548) и `cancelByCustomer` (после :657):
   `UPDATE delivery_orders SET status='CANCELLED', cancelled_at=now()
    WHERE order_id = $orderId AND status <> 'DELIVERED'`.
2. Для затронутых строк с `courier_id IS NOT NULL`:
   `UPDATE couriers SET status='AVAILABLE', current_order_id=NULL
    WHERE id IN (...)` (в той же транзакции).
3. `writeOutboxEvent` для каждой закрытой доставки:
   `eventType: 'delivery.status_changed'`, `payload: { v:1, deliveryId, orderId, from, to:'CANCELLED' }`
   (формат как в `delivery.service.ts:445-451`) → `/staff` получит `delivery:status_changed`.
4. Frontend: `app/pages/courier/index.vue` уже слушает `delivery:*`; проверить,
   что при `CANCELLED` карточка уходит из «Активных» и не предлагает accept.
5. Тесты: unit на транзакционную связность + e2e «клиент отменил после accept →
   доставка CANCELLED, курьер AVAILABLE, лента обновилась через socket».
6. Docs: `docs/tasks/R1.5a.md`, `docs/api-contracts.md`, `docs/frontend-contract-sync.md`.

## 7. B8 / C4,C7,C9 — Смена курьера, номер заказа, управление составом (P1)

**Часть 1 — `POST /courier/status` (C4):**
1. `delivery.dto.ts`: `courierStatusSchema = z.object({ status: z.enum(['AVAILABLE','OFFLINE']) })`.
2. `delivery.controller.ts` в `CourierController`:
   `@Post('status') async setStatus(@CurrentTenant…, @CurrentUser…, @Body(zodPipe({body: courierStatusSchema})) dto)`
   → `requireCourierId(...)` → `this.delivery.setCourierStatus(tenantId, courierId, dto.status)`.
3. `delivery.service.ts`: `withTenantTx` → `UPDATE couriers SET status = $status
   WHERE id = $courierId` (запретить смену в `DELIVERING`? — только если есть активное
   назначение: проверить `current_order_id IS NULL`, иначе 409).
4. `acceptDelivery` уже проверяет `OFFLINE → 403` (`delivery.service.ts:304-306`) —
   сохранить; сделать сообщение понятным («Вы не на смене»).
5. Контракт: `backend/docs/api-contract.md` строка «Курьер» + `frontend-contract-sync.md`.

**Часть 2 — `orderNumber` в `DeliveryResponse` (C7):**
1. `delivery.service.ts:21-49`: добавить `orderNumber: number` в `DeliveryResponse`.
2. Во всех SELECT для ответа (`mapDeliveryRow`, `getCourierDelivery`, `listDeliveries`)
   добавить `JOIN orders ON orders.id = delivery_orders.order_id` и поле `orders.order_number`.
3. Frontend: `app/services/api/backend-types.ts` (`BackendDeliveryRow`),
   `app/types/domains/delivery.ts` (`CourierTask.orderNumber`),
   `app/services/api/mappers.ts` (`mapCourierTask`),
   `app/pages/courier/index.vue` и `delivery/[id].vue` — показывать «Заказ №…»,
   `app/services/mock/data/couriers.ts` / `courierRepository.ts` — mock-паритет.
4. E2E: два заказа на один адрес различаются по номеру в ленте.

**Часть 3 — управление курьерами в админке (C9):**
1. Backend: `POST /tenant/couriers` (создать профиль: name/phone, опционально `userId`),
   `PATCH /tenant/couriers/:id` (name/phone/status), роли `TENANT_OWNER, MANAGER`;
   zod DTO, `withTenantTx`, аудит.
2. Frontend: `app/services/api/endpoints/delivery.ts` или новый `couriers.ts`,
   `app/pages/admin/delivery/couriers.vue` — форма создания/редактирования,
   тумблер AVAILABLE/OFFLINE, mock-паритет, e2e.

## 8. B9 / C6 — Подтверждение публикации `courier:location` (P1)

**Проблема:** фронт уже подписан на `courier:location:ack`
(`useCourierLocation.ts:144-154`, `waitForCourierLocationAck`), но
`backend/src/modules/realtime/staff.gateway.ts:45-78` не шлёт ack и молча
глотает все отказы → UI помечает позицию «не подтверждена» даже при успехе.

**Шаги:**
1. В `staff.gateway.ts` обработчик `courier:location` принимать ack-колбэк
   Socket.io (последний аргумент `ack?: (res: {ok:boolean; code?:string; recordedAt?:string}) => void`).
2. При успехе: `ack?.({ ok: true, recordedAt: published.recordedAt })`;
   при throttle — `ack?.({ ok: true, skipped: true })` (не считать ошибкой);
   в `catch (error)`: `ack?.({ ok: false, code: error instanceof AppError ? error.code : 'INTERNAL' })`
   (не ронять сокет).
3. Сверить имя события/формат с фронтовым `waitForCourierLocationAck`
   (`app/services/realtime/` / `app/composables/domain/delivery/useCourierLocation.ts`):
   если фронт ждёт событие `courier:location:ack` в `/staff`, слать
   `this.server.to(room).emit('courier:location:ack', …)` **или** перевести фронт
   на socket-ack (выбрать один канал, зафиксировать в `docs/realtime.md`).
4. Тесты: e2e socket «курьер → courier:location → ack ok / ack error на чужом назначении»;
   e2e UI «при ack ok нет предупреждения «не подтверждено»».

## 9. F9, F10 — Фронтенд после B8/B4 (P1)

**F9 `feat(courier)`: тумблер «На смене» (зависит B8, часть 1)**
- `app/stores/courier.ts`: `shiftStatus: 'AVAILABLE' | 'OFFLINE'`, `setShiftStatus()`;
  `app/pages/courier/index.vue` / `CourierNav.vue`: кнопка с `data-testid="courier-shift-toggle"`,
  бейдж, при `OFFLINE` кнопки «Принять» задизейблены с подсказкой;
  `app/services/api/endpoints/courier.ts` → `POST /courier/status`;
  `courierRepository` — состояние смены в sessionStorage; unit + e2e.

**F10 `feat(courier)`: группировка и достоверный заработок (зависит B4 + B8, часть 2)**
- `app/pages/courier/index.vue`: разделить «Активные» и «История» (или фильтр по B4),
  показывать `orderNumber` в карточке и детали;
- убрать `ownDeliveries` из ленты как источник разбивки (C8): либо показывать
  только агрегат `GET /courier/earnings`, либо добавить backend-эндпоинт
  `GET /courier/earnings/items?from&to` с постраничным списком доставок за период
  (сумма строк = `totalTariff` агрегата); mock-паритет + e2e сверки суммы.

## 10. C10, C11, C12 — Уточнения P2

- **C10:** в `frontend/docs/api-contracts.md` (раздел живой геопозиции) заменить
  «интервал ≥10 с» на фактические `5 s` (`COURIER_LOCATION_THROTTLE_MS = 5000`),
  сверить с `backend/docs/realtime.md`.
- **C11:** в `app/pages/courier/delivery/[id].vue` добавить ссылку «Маршрут»
  на OSM `https://www.openstreetmap.org/directions?to=<lat>,<lon>` (при наличии
  координат) или встроить `DeliveryMap` с точкой адреса; `safeExternalUrl` для ссылки
  (правило S7), `target="_blank" rel="noopener noreferrer"`.
- **C12:** in-app индикатор нового задания в `app/pages/courier/index.vue`
  (звуковой/баннер при `delivery:*` с новым `WAITING`, с respecting `prefers-reduced-motion`
  и без автозапуска звука до пользовательского жеста); push/VAPID — отдельная задача
  при наличии backend Web Push.

## 11. Продуктовые решения до старта

1. **Подтверждение доставки клиентом (F3 исходного аудита):** сейчас
   `DELIVERED` → `COMPLETED` автоматически. Нужен ли отдельный шаг
   «Подтвердить получение» (новый статус / поле `confirmed_at`) — решение
   блокирует изменение `delivery.service.ts:403-410` и `orders` status map.
2. **Отмена после accept (B6/C1):** вариант А (отмена + `CANCELLED` доставки)
   или Б (запрет отмены после accept).
3. **`customerName` (B3):** вариант А (имя из заказа) или Б (имя из карточки `customers`).
4. **Смена канала ack (B9):** socket-ack колбэк или событие `courier:location:ack`.

## 12. Порядок исполнения и зависимости

```
B1 (профиль) ──┐
B2 (uuid)      ├──> B8 (смена + orderNumber + CRUD) ──> F9 (тумблер) ──> F10 (группировка)
B9 (ack)  ─────┤
B6 (отмена) ───┤
B3 (имя) ──────┤
B4 (пагинация) ┴──────────────────────────────────────> F10
C10/C11/C12 — независимые мелкие задачи
```

Рекомендуемый порядок: **B2 → B1 → B9 → B6 → B3 → B4 → B8 → F9 → F10 → C10/C11/C12**.
B2 и B1 дают быстрый выигрыш (убирают 500 и 404 для новых курьеров),
B9 добивает уже готовый фронтенд F11, B6 закрывает P0-рассинхрон отмены.

---

Ссылка на исходный аудит: `docs/live-order-flow-audit.md`.
