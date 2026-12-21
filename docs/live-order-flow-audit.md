# Живой аудит сценария заказа: витрина → кухня → курьер → клиент

Дата: 2026-12-21. Репозиторий: `frontend` (Nuxt 4), проверка шла в реальном браузере
пользователя (Chrome через инструмент `browse`) против реального backend `:4000`
(NestJS + Postgres + Redis в Docker). Режим фронта — real (`.env`: `NUXT_PUBLIC_ENABLE_MOCKS=false`).

Документ фиксирует результаты живого прогона и план исправления. Это не спецификация
нового поведения: пункты «Продуктовое решение» требуют отдельного решения до реализации.

## 1. Что прогонялось

| Сценарий | Результат |
|---|---|
| Один заказ №704 `d5556021-7d6f-405e-9435-28ed220e50ce`, адрес «ул. Тверская, 10, Москва» | Создан через UI → кухня `CREATED → CONFIRMED → COOKING → READY` → курьер принял и прошёл `ASSIGNED → PICKED_UP → DELIVERING → DELIVERED` → заказ `COMPLETED`, клиент поставил 5★. Статусы у клиента менялись без перезагрузки страницы (realtime подтверждён). |
| Пять заказов №705–709, разные адреса (Тверская 12, Арбат 5, Мира 20, Пушкина 7, Ленина 3), **пять разных курьеров** | Все пять прошли кухню и доставку, финальный статус `COMPLETED` у всех; accept возвращал 201, смена статуса deliveries — 200, ошибок на мутациях нет. Управление пятёркой делалось браузерными API-вызовами с токенами каждой роли (общий cookie-jar браузера не позволяет держать пять сессий одновременно в UI). |
| Живая геопозиция (заказ №710, `6a094335-…`) | Переключатель включается, но координаты не приходят: в реальном браузере нет разрешения геолокации (`getCurrentPosition` → timeout, code 3). Realtime-проекцию на карте клиента проверить не удалось. |

Итог: основной жизненный цикл работает и realtime-уведомления приходят, но
«без сбоев» утверждать нельзя — найдено 12 дефектов живого прогона (три блокируют
обычного пользователя), плюс code-review курьерского кода добавил находки C1–C12
(раздел 2.1), из них два P0: отмена заказа не закрывает доставку и смена статуса
чужой доставки курьером.

## 2. Найденные проблемы

### P0 — блокирующие

| ID | Проблема | Evidence / место |
|---|---|---|
| F1 | Оформление молча игнорирует 422. При сумме ниже минимума доставки backend отвечает `VALIDATION_ERROR {minOrder:"300.00", subtotal:"250.00"}`, форма не показывает ошибку и не навигирует. | `POST /api/v1/orders` → 422; вероятно `app/composables/domain/orders/useCheckout.ts`, `app/components/domain/orders/CheckoutForm.vue` |
| F2 | Гостевой detail заказа дёргает `GET /orders/:id` без токена → 403 (до 5 раз за страницу), только потом с `?token=` → 200. Лишние ошибки в консоли и лишние запросы при realtime-рефреше. | 5× `403 Forbidden` в консоли клиентской вкладки; `app/pages/client/orders/[id].vue`, `app/services/api/endpoints/orders.ts` |
| B3 | `customerName` различается между ответами: при создании «Тестовый Клиент», в detail/админке/кабинете курьера «Иван». | Create `201` vs `GET /orders/:id?token=…` `200`; источник поля в backend/маппере |
| B1 | Приглашённый курьер не может работать: `POST /tenant/staff/accept` создаёт только `public.users`, не создаёт профиль в tenant-схеме `couriers` → все `/courier/*` отвечают 404 «Профиль курьера не зарегистрирован в точке». Проверено на четырёх новых курьерах. | `backend/src/modules/staff/staff.service.ts`, `accept()`; обход в тесте — ручная вставка строк в `tenant_demo_shaurma.couriers` |
| F3 | Нет шага подтверждения доставки клиентом: курьер ставит `DELIVERED` → заказ сразу `COMPLETED`; у клиента только оценка. | `backend/src/modules/delivery/delivery.service.ts` (синхронизация статуса заказа), UI заказа — кнопки подтверждения нет |
| F4 | Геолокация висит без ошибки: toggle активен, UI показывает «Ожидание координат…» бесконечно при отказе/таймауте разрешения. | `app/composables/domain/delivery/useCourierLocation.ts`, `app/pages/courier/delivery/[id].vue` |

### P1

| ID | Проблема | Evidence / место |
|---|---|---|
| B2 | `/courier/delivery/undefined` → **500 Internal Server Error** вместо 422/404 (нет zod-валидации `uuid` на параметре `:id`). | Консоль курьерской вкладки: 2× 500 |
| B4 | Лента курьера: 41+ задач без пагинации и фильтров; backend жёстко `.limit(100)`. | `GET /courier/delivery`, `app/pages/courier/index.vue` |
| B5 | Очередь кухни забита старыми сид-заказами («Принят 9 дней назад»), новые не вынесены наверх, быстрого фильтра нет. | `/admin/queue` |
| F5 | `/tenant-required` для роли не-SUPER_ADMIN вызывает `/platform/tenants` → 403 и SSR-ошибку (проявилось снова: сессия tenant `deluxenew`). | `app/pages/tenant-required.vue`, `app/services/api/endpoints/tenants.ts:19-20` |
| F6 | Блок «Оцените доставку» показывается уже на статусе «В доставке», до завершения заказа. | `app/pages/client/orders/[id].vue` |
| — | Dev-overlay: дубль-импорт `actions` (`stores/addresses.ts` vs `stores/favorites.ts`) — известный предупреждение, не новый сбой. | На всех вкладках |

### 2.1. Дополнительные находки — курьерский сценарий (code-review, 2026-12-21)

После живого прогона курьерский сценарий проверен ещё и по коду: фронт `/courier/*`
(`pages`, `stores/courier.ts`, `useCourierLocation`, mock `courierRepository`,
`layouts/courier.vue`, PWA-шелл) и backend (`delivery`, `orders`, `staff`,
`realtime/staff.gateway`, `outbox-dispatcher`, tenant-схемы). Новые ID — C1…C12
(C = courier), чтобы не смешивать с F/B из таблицы выше.

#### P0

| ID | Проблема | Evidence / место |
|---|---|---|
| C1 | Отмена заказа клиентом не закрывает доставку: `cancelByCustomer` (R1.5a) вообще не трогает `deliveryOrders` → отменённый заказ остаётся WAITING в ленте курьера и доступен для accept. Owner-`cancelOrder` закрывает только WAITING; ASSIGNED/PICKED_UP/DELIVERING переживают отмену заказа без события доставки — курьер об отмене не узнаёт, а `advance` по отменёному заказу даёт рассинхрон (синхронизация статуса best-effort молча пропускается). | `backend/src/modules/orders/orders.service.ts` — `cancelOrder()` (update deliveries `WHERE status='WAITING'`), `cancelByCustomer()` (нет update доставок) |
| C2 | Любой курьер может менять статус чужой доставки: `PATCH /tenant/delivery/:id/status` разрешён роли COURIER (даже без tenant-профиля — `requireCourierId` там не вызывается), но `updateDeliveryStatus` не сверяет владение (`courierId`). Чужой курьер может поставить DELIVERED — «освободить» реального курьера и закрыть доставку, которую тот не завершал; PICKED_UP/DELIVERING навязываются так же. | `backend/src/modules/delivery/delivery.controller.ts` (`@Roles(…'COURIER')`, user не передаётся в сервис), `delivery.service.ts` `updateDeliveryStatus()` |

#### P1

| ID | Проблема | Evidence / место |
|---|---|---|
| C3 | accept/advance молча падают: экшены `accept`/`advance` стора не выставляют `error`, а страницы глотают его пустым `.catch(() => undefined)`. 409 «задание уже занято» и сетевые ошибки невидимы — курьер видит «кнопка нажала, ничего не произошло». | `frontend/app/stores/courier.ts`, `app/pages/courier/index.vue`, `app/pages/courier/delivery/[id].vue` |
| C4 | Нет управления сменой (онлайн/офлайн): в enum `couriers.status` есть OFFLINE, `acceptDelivery` отвечает 403 «Курьер офлайн», но эндпоинта и UI для постановки/снятия со смены нет. Любой новый курьер всегда AVAILABLE; тумблера «на смене» в кабинете нет. | `backend/src/database/schema/tenant/couriers.ts`, `delivery.service.ts` `acceptDelivery()` |
| C5 | Геолокация (уточняет аудит F4): error-callback у `watchPosition` в коде есть, но Chrome НЕ вызывает колбэк, пока ждёт ответа на permission-prompt (timeout к самому прому не применяется) → «Ожидание координат…» висит бесконечно. Нет watchdog-таймера и пре-проверки `navigator.permissions.query('geolocation')`. | `frontend/app/composables/domain/delivery/useCourierLocation.ts` |
| C6 | Socket `courier:location` без подтверждения: гейтвей молча проглатывает все отказы (нет профиля курьера, чужое назначение, неактивный статус, кривые координаты) — UI показывает «Отправлено», хотя в Redis ничего не легло; REST-фолбэк при том ошибки показывает. Два канала публикации наблюдаются по-разному. | `backend/src/modules/realtime/staff.gateway.ts` (пустой `catch`), `useCourierLocation.ts` |
| C7 | Курьер не может опознать заказ: `orderNumber` отсутствует в `DeliveryResponse` (маппер админки прямо комментирует «номер backend не доезжает»), в `CourierTask` поля нет. Два заказа на один адрес в ленте/детали неразличимы. | `backend/src/modules/delivery/delivery.service.ts` `DeliveryResponse`, `frontend/app/services/api/mappers.ts`, `app/types/domains/delivery.ts` |
| C8 | Разбивка заработка может расходиться с агрегатом: блок «По доставкам» строится из задач ленты (свои + limit 100 backend), агрегат считается backend'ом по всем DELIVERED за период — строки могут отсутствовать, сумма не сходится. | `frontend/app/pages/courier/index.vue` (`ownDeliveries`) |

#### P2

| ID | Проблема | Evidence / место |
|---|---|---|
| C9 | Курьера завести в систему можно только руками через SQL: invite/accept (B1) и `changeRole` → COURIER создают лишь `public.users`; админ-страница курьеров read-only (список + override рейтинга); эндпоинта/UI создания курьера нет. Шире B1: даже с бэкфиллом управлять составом курьеров в UI нечем. | `backend/src/modules/staff/staff.service.ts`, `frontend/app/pages/admin/delivery/couriers.vue` |
| C10 | Расхождение доков: `docs/api-contracts.md` обещает «интервал ≥10 с», фактически троттл 5 с (`COURIER_LOCATION_THROTTLE_MS = 5000` и на фронте, и на backend). | `frontend/docs/api-contracts.md`, `backend/src/common/geo/courier-location.ts` |
| C11 | Курьеру нет маршрута: в задании есть текст адреса и lat/lon, но нет ни карты, ни ссылки на внешний навигатор — курьер копирует адрес вручную. | `frontend/app/pages/courier/delivery/[id].vue` |
| C12 | Нет in-app-уведомления о новом задании: лента перезагружается по `delivery:*`, но нет звука/бейджа/баннера; PWA-шелл есть (`usePwaInstall`), push не подключён. Ожидание курьера — главный сценарий «принять быстро». | `frontend/app/pages/courier/index.vue`, `app/composables/usePwaInstall.ts` |

## 3. План исправления

Один conventional-коммит на задачу, по одному гейту-прогону на этап.

Примечание к нумерации: пункты 3–4 фронтенд-плана соответствуют дефектам таблицы
**F4** (геолокация) и **F6+F5** (оценка/tenant-гейт), а не F3/F4 по ID таблицы —
ниже ориентир единый: ID таблицы дефектов («Найденные проблемы»), ID кода-ревью — C.

### Фронтенд (F)

1. **F1 `fix(checkout)`** — пробросить `ApiError.details` в форму: «Минимальная сумма доставки 300 ₽», плюс предпроверка суммы корзины до POST. Файлы: `app/composables/domain/orders/useCheckout.ts`, `app/components/domain/orders/CheckoutForm.vue`. Тесты: unit на маппинг ошибки + e2e с перехватом 422.
2. **F2 `fix(orders)`** — гостевой detail сразу запрашивается с `?token=` из `sp_order_token_<id>`; убрать повторные безтокенные GET из realtime-рефреша. Файлы: `app/pages/client/orders/[id].vue`, `app/services/api/endpoints/orders.ts`. Тест: e2e с проверкой отсутствия 403 в консоли.
3. **F3 `fix(courier)`** (= дефект F4 таблицы, C5) — обработка `PERMISSION_DENIED`/`TIMEOUT`/watchdog в `useCourierLocation`, видимая ошибка в UI; e2e с отказом геолокации.
4. **F4 `fix(ui)`** (= дефекты F6+F5 таблицы) — оценка только при `COMPLETED`; ролевой гейт списка тенантов на `/tenant-required` (совпадает с задачей T6 предыдущего плана).
5. **F7 `fix(courier)`** (C3) — показывать ошибки accept/advance: стор выставляет `error` + тост, 409 → «Задание уже занято» и перезагрузка ленты; пустые `.catch(() => undefined)` в страницах убрать. Mock-паритет: `courierRepository` уже отдаёт 409 на гонку. e2e: смоделировать занятость задания и проверить видимую ошибку.
6. **F8 `fix(courier)`** (C5, уточнение пункта 3) — пре-проверка `navigator.permissions.query('geolocation')` + watchdog ~15 с без колбэка → явная ошибка («Браузер ждёт разрешения»); автостоп watch при `delivered`/`cancelled` задачи (иначе публикация будет ошибаться каждые 5 с); предупреждение, что трекинг остановится при уходе с страницы детали. e2e в контексте с denied-геолокацией.
7. **F9 `feat(courier)`** (C4) — тумблер «На смене» в layout/`CourierNav` + бейдж доступности; accept при офлайне задизейблен с подсказкой (403 → сообщение в UI). Требует backend B8 (`POST /courier/status`); mock-паритет — состояние смены в `courierRepository`.
8. **F10 `feat(courier)`** (C7, C8, B4) — группировка ленты «Активные / История» и номера заказов (после B8); разбивка заработка «По доставкам» из бэкенд-агрегата, а не из ленты (иначе строки расходятся с итогом).
9. **F11 `fix(courier)`** (C6) — подтверждение публикации позиции: ack-событие `courier:location:ack` от гейтвея либо явный статус «позиция не подтверждена сервером» в UI; REST-фолбэк уже показывает ошибки — выровнить поведение каналов.

### Бэкенд (B, отдельный репозиторий, после подтверждения)

1. **B1 `fix(staff)`** — при accept роли COURIER создавать profiles-строку в tenant-схеме в `withTenantTx`; идемпотентный backfill для уже приглашённых; e2e `invite → accept → /courier/delivery = 200`.
2. **B2 `fix(courier)`** — zodPipe `uuidParamSchema` на `:id` → 422 вместо 500.
3. **B3 `fix(orders)`** — единый источник `customerName` при создании и чтении заказа (диагностика createOrder и `mapOrder`).
4. **B4 `feat(courier,queue)`** — пагинация/фильтры ленты курьера; сортировка очереди кухни по убыванию даты + подсветка новых.
5. **B6 `fix(orders)`** (C1) — отмена заказа закрывает доставку в той же транзакции: `cancelByCustomer` и `cancelOrder` переводят доставку в `CANCELLED` + outbox `delivery.status_changed` (курьер получает событие через `/staff`, лента перезагружается). Обработка доставок ASSIGNED/PICKED_UP/DELIVERING — по продуктовому решению ниже. Тесты: unit на переходы + e2e «клиент отменил после accept → доставка CANCELLED, лента курьера обновилась».
6. **B7 `fix(delivery)`** (C2) — владение для COURIER при смене статусов: отдельный `POST /courier/delivery/:id/status` с `requireCourierId` и zod-dto (tenant-эндпоинт остаётся для OWNER/MANAGER без проверки владения); курьерский фронт переключается на новый эндпоинт. Тесты: e2e «курьер не может продвинуть чужую доставку → 404».
7. **B8 `feat(courier)`** (C4, C7, развитие B4) — `POST /courier/status` (AVAILABLE↔OFFLINE, zod-dto); `orderNumber` в `DeliveryResponse` (лента/деталь курьера и админ-доставки получают номер заказа); пагинация/фильтр ленты по B4. Контракты: backend `docs/api-contract.md` «Курьер» + строка `frontend-contract-sync.md` №26.

### Продуктовое решение (до F3/B3)

Нужен ли шаг «клиент подтвердил доставку» до `COMPLETED`. Без него пункт 3 исходного
сценария формально не выполняется: подтверждение сейчас заменено автоматическим
завершением при `DELIVERED`.

Дополнительные решения из кода-ревью курьера:

- **Отмена после принятия курьером** (C1): разрешить отмену с автоматическим
  `CANCELLED` доставки и уведомлением курьера (outbox/Telegram), либо запрещать
  отмену, пока доставка ASSIGNED/PICKED_UP/DELIVERING (только окно до accept)?
  Решение блокирует B6 и уточняет R1.5a.
- **Маршрут курьера** (C11): карта с маршрутом до адреса (Leaflet+OSM — бесплатный
  стек уже выбран) или внешняя ссылка-навигатор? Минимальный вариант — ссылка на
  OSM/Google Maps по lat/lon из задания.
- **Уведомление о новых заданиях** (C12): in-app звук/баннер при новом WAITING или
  PWA-push? Канал Telegram уже привязан к курьерам через outbox по событиям заказа —
  можно продлить его на «появилась доставка».

### Гейты

- Frontend: `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e` (e2e — только на изолированном mock-сервере, `reuseExistingServer` переиспользует ручной dev-сервер и ломает прогон против real-БД).
- Backend: lint, typecheck, unit, arch (+ e2e при поднятой инфраструктуре).
- После push — дождаться зелёного GitHub Actions; красный CI задачу не закрывает.

## 4. Состояние окружения и тестовые данные

- Backend API и worker были остановлены к началу проверки и подняты (`npm run start:dev`,
`npm run worker:dev` в `D:\pro\food\backend`); фронт остался в исходном real-режиме.
- В демо-БД созданы тестовые данные: 7 заказов (№704–710) и 4 курьерских аккаунта
`stress-courier-2…5@demo.local` (пароль `ChangeMe123!`) с профилями в `tenant_demo_shaurma.couriers`.
Они оставлены намеренно, чтобы не ломать историю заказов; при необходимости удаляются вручную.
- Realtime подтверждён на живых сокетах (клиент видел смены статусов без перезагрузки).
Живая геопозиция **не проверена**: нет разрешения геолокации в браузере; это же проявилось
как дефект F4.

## 5. Связь с предыдущими задачами

- `docs/tasks/R1.1a.md` … `R1.1d.md` — базовый курьерский контракт; дефекты B1/B2/B4
  и находки C1–C12 расширяют его, но не отменяют.
- `docs/api-contracts.md`, `docs/frontend-contract-sync.md` — при B1/B2/B3/B7/B8 обновить
  таблицы синхронизации (правило: изменения контракта → оба дока + e2e); попутно исправить
  «интервал ≥10 с» на 5 с (C10, `docs/api-contracts.md`, раздел живой геопозиции).
- `docs/realtime.md` — при F3/F8/F11 уточнить поведение при потере соединения/geolocation-ошибке
  и ack публикации `courier:location`.
- `docs/tasks/R1.5a.md` — C1: отмена клиента не закрывает доставку (`cancelByCustomer` не
  трогает `deliveryOrders`); решение по отмене после accept блокирует B6.
- `docs/tasks/R1.3a.md` — C9: инвайт/accept роли COURIER не создаёт tenant-профиль курьера
  (B1); управление составом курьеров в админке отсутствует.
- `docs/tasks/R1.2a.md` — курьерские уведомления идут через outbox-Telegram по событиям заказа;
  отдельного события «появилась доставка» нет (C12).
