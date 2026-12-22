# Realtime-слой фронтенда

Документ описывает жизненный цикл socket-соединений фронтенда. Протокол
сервера зафиксирован в `backend/docs/realtime.md` (heartbeat, sync:resume,
error:*); здесь — клиентская сторона.

## Скоупы соединений

Одно соединение на ключ скоупа (`app/stores/realtime.ts`, module-level Map —
сокеты несериализуемы, в Pinia state живут только статусы):

| Скоуп | Namespace | Кто подключается | Auth (handshake) |
| --- | --- | --- | --- |
| `staff` | `/staff` | tenant_owner / tenant_manager | `{token}` — accessToken сессии |
| `platform` | `/platform` | platform_admin | `{token}` |
| `client:<orderId>` | `/client` | трекинг заказа | `{token}` (клиент вошёл) либо `{tenantSlug, orderId, orderToken}` (гость) |

Ключи state: `'staff'`, `'platform'`, `'client:<orderId>'`; статусы —
`idle | connecting | connected | error`.

Роли подключаются плагином `app/plugins/realtime.client.ts` (только client,
mock-режим — realtime полностью выключен). Страницы клиентских заказов
(`/client/orders/[id]`) подключаются сами по orderId.

## Сессия и токены (N1/N2)

- accessToken живёт в `sp_session` (15 мин), user — в `sp_refresh` (7 дней;
  refreshToken — только mock-режим). S3: в real-режиме refresh-токен —
  httpOnly-cookie backend `refresh_token`, JS его не видит; refresh идёт
  POST-без-тела с `credentials: 'include'` (см. `docs/security.md`).
  Сессия с пустым accessToken считается «доступной к refresh», но **не**
  валидным токеном:
  - `sessionTokenAuth`/buildAuth не отдают пустой токен;
  - `open()` при отсутствии auth делает проактивный `refreshAccessToken`
    и пересозывает сокет со свежим токеном (один round-trip без error:auth);
  - `withRefresh` в `http.ts` делает то же до первого API-запроса.

## Обработка error:auth и cap ретраев (N2)

`error:auth` = сервер отбивает handshake (протухший/чужой токен):

1. сокет закрывается окончательно (авто-reconnect с тем же токеном бессмысленен);
2. refresh выполняется **не более 2 раз на скоуп** (`AUTH_RETRY_CAP`,
   счётчик `authRetries` — module-level Map, вне reactive state);
3. после refresh — один ретрай `open()` со свежим токеном;
4. если счётчик превышен — стоп: `lastError = 'REALTIME_AUTH_CAP'`, refresh
   больше не зовётся (иначе — бесконечный refresh-шторм при повторных
   отказах сервера);
5. счётчик сбрасывается при успешном `connect` и при `disconnect`
   (сознательное переподключение начинается с чистого листа).

Прочие ошибки: `error:heartbeat` (пропуск hb:ack — сервер кикнет, socket.io
переподключится сам), `error:sync` (проблема догона). Обе фиксируются в
`lastError` и не рвут соединение.

## Курсор resync (sequence)

- Курсор — последний видемый `sequence` из live-пayload'ов и `sync:events`;
  персистится в localStorage (staff/platform — один на скоуп, клиентский —
  на заказ; staff сбрасывается при смене тенанта).
- После реконнекта фабрика шлёт `sync:resume {sequence}`; сервер досылает
  пропущенные события через `sync:events`.
- Первичный connect с курсором 0 не делает resume (стартовые данные приходят
  через REST).

## Heartbeat

Сервер каждые 15 с шлёт `hb:ping {seq, t}` — клиент обязан ответить
`hb:ack {seq}` с тем же seq (делает фабрика). 2 пропуска подряд →
`error:heartbeat` + дисконнект сервера; socket.io переподключается сам.

## Регистр статусов заказа (N10)

Проекция `order:status_changed` шлёт `to` из backend pgEnum `order_status` —
UPPERCASE: `CREATED | CONFIRMED | COOKING | READY | DELIVERING | COMPLETED |
CANCELLED` (`backend/src/database/schema/tenant/orders.ts`). Формат фронтенда
— lowercase. `normalizeOrderStatus()` (`app/composables/domain/orders/useOrderStatus.ts`)
принимает ОБА регистра; backend `CONFIRMED` маппится в `accepted` (как
`ORDER_STATUS_MAP` в mappers). `DELIVERED`/`SERVED` в контракте backend
отсутствуют — не принимаются. Скрытие позиции очереди на
`/client/orders/[id]` использует `isQueueDoneStatus`/`isReadyStatus`
(терминальные: ready/completed/cancelled, оба регистра).

## Публикация геопозиции курьера (F3/F8/F11)

Кабинет курьера (`app/composables/domain/delivery/useCourierLocation.ts`)
публикует позицию только после явного включения (`courier-location-toggle`):

- **Каналы**: mock → REST `courierRepository`; real → socket `/staff`
  `courier:location {deliveryId, lat, lon}` (троттл 5 с), нет соединения →
  REST-фолбэк `POST /courier/delivery/:id/location`
  (`courier-location-fallback`).
- **Ошибки геолокации видны** (F3, C5): error-колбэк `watchPosition`
  маппится `courierGeoErrorText` (запрет / позиция недоступна / таймаут) →
  `courier-location-error`; состояние «Ожидание координат…» не висит.
- **Пре-проверка разрешения и watchdog** (F8, C5):
  `navigator.permissions.query({name:'geolocation'})` — при явном `denied`
  watch не стартуем (ошибка сразу); при `prompt` — watchdog
  `COURIER_GEO_WATCHDOG_MS` (15 с) без первого колбэка → «Браузер ждёт
  разрешения». Автостоп watch при `delivered`/`cancelled` задачи; при уходе
  со страницы детали UI предупреждает, что трекинг остановится.
- **Подтверждение публикации** (F11, C6): сервер отвечает на
  `courier:location` ack-событием `courier:location:ack {deliveryId, ok}`
  (гейтвей `/staff`). Фронт ждёт ack `COURIER_LOCATION_ACK_TIMEOUT_MS` (5 с,
  `waitForCourierLocationAck`): ack `ok:false` или таймаут → статус
  «Позиция не подтверждена сервером» (`courier-location-unconfirmed`),
  а не ложное «Отправлено». REST-канал ошибки показывает как есть
  (`courier-location-error`) — поведение каналов выровнено: публикация
  либо подтверждена, либо явно помечена. Backend ack пока не шлёт
  (empty catch в `staff.gateway.ts`) — до его реализации socket-канал
  честно показывает «не подтверждена» (backend-задача, отдельный репозиторий).

## Тесты

- `tests/unit/services/socket-factory.spec.ts` — протокол фабрики
  (heartbeat, resume, onAny);
- `tests/unit/stores/realtime-store.spec.ts` — error:auth/refresh, cap N2,
  сброс счётчиков, NO_AUTH;
- `tests/unit/composables/courier-location-*.spec.ts` — канал публикации,
  ошибки геолокации (F3), permissions-нормализация (F8), ack публикации
  (F11);
- `tests/e2e/*` — mock-режим realtime не поднимает (проверяется, что страницы
  работают без сокетов).