# API-контракты (фактические — сверены с кодом, декабрь 2026)

Документ описывает **реальные запросы** frontend к backend (real-ветка
`app/services/api/endpoints/*`), а не wishlist. Схемы ответов — типы
`Backend*` из `app/services/api/backend-types.ts` (мэппинг в домен —
`app/services/api/mappers.ts`). Mock-режим отдаёт те же доменные типы из
репозиториев `app/services/mock/repositories/*`.

## Конвенции (`app/services/api/http.ts`)

- База: `NUXT_PUBLIC_API_BASE_URL` (например `http://localhost:4000/api/v1`).
- Конверт успеха: `{ data: T }`; списки — `{ data: T[], meta }`
  (`apiFetchList` возвращает `{ items, meta }`; `meta` — пагинация:
  `page/pageSize/total/totalPages?/hasMore`; `hasMore` — курсор пагинации).
- Конверт ошибки: `{ error: { code, message, details, requestId } }` →
  нормализуется в `ApiError` (`toApiError`).
- Заголовки на каждый запрос: `X-Request-ID` (уникальный UUID, трассировка),
  `Accept: application/json`, `Authorization: Bearer <accessToken>` (если есть
  сессия), `X-Tenant-Slug` (валидный slug из опции запроса или cookie).
- Таймаут по умолчанию — 15 с; поддерживается отмена через `signal`.
- 401 (только client): один refresh через `refreshAccessToken` с refresh-локом,
  повтор; refresh не удался — нормализованная ошибка. На SSR 401 не ретраится.
  S3: refresh — POST `/auth/refresh` **без тела** с `credentials: 'include'`
  (токен прикладывает браузер из httpOnly-cookie backend `refresh_token`) и
  заголовком `X-Requested-With` (CSRF-guard backend: заголовок обязателен на
  refresh/logout; тот же заголовок стоит на всех запросах `rawRequest`).
- Деньги — **целые копейки** (`MoneyCents`), на wire часто строки (`mapMoney`).
- Даты — ISO 8601.
- Идемпотентность: `Idempotency-Key` (POST /orders, POST /payments).

## Эндпоинты

### Auth (`endpoints/auth.ts`)

| Метод и путь | Тело / query | Ответ |
|---|---|---|
| `POST /auth/login` | `{ email \| phone, password }` (ровно одно поле) | `BackendTokenPayload`; refresh — httpOnly-cookie `refresh_token` (S3: тела без токена). **S5**: 5 неудач на identifier → lock 15 мин → `429 RATE_LIMITED` (даже с верным паролем); IP-лимит 10/мин |
| `POST /auth/register` | `{ email, password, name, tenant: { slug, name } }` | `BackendTokenPayload` (refresh — cookie, S3). **S6**: IP-лимит 3/час → `429 RATE_LIMITED` на 4-й регистрации |
| `POST /auth/customer-register?tenant=<slug>` | `{ name, email, phone, password }` | `BackendTokenPayload` (refresh — cookie, S3) |
| `POST /auth/password-request` | `{ identifier }` (email или телефон) | `PasswordResetRequestResult`; **S4**: real-режим — нейтральный `{message}` (201 при любом исходе, email не раскрывается); mock — `{message, token}` для демо-сценария |
| `POST /auth/password-reset` | `{ token, password }` | `{ message }` |
| `POST /auth/logout` | тело пустое (S3: токен — httpOnly-cookie) | 201 с пустым телом (дефолт Nest) |
| `GET /auth/me` | — | `{ user: BackendAuthUser, plan }` |
| `PATCH /auth/me` (B1/B3) | `ProfileUpdateRequest`: `{ name?, email?, phone?, currentPassword? }` (минимум одно поле; throttle 10/мин) | `{ user: BackendAuthUser }` → `AuthUser` через `mapAuthUser` |
| `POST /auth/avatar` (O1) | multipart `file` (jpeg/png/webp ≤5 МБ, magic bytes на backend) | `{ user: BackendAuthUser }` → `AuthUser` (avatarUrl) через `mapAuthUser` |
| `POST /auth/password-change` (O2) | `{ currentPassword, newPassword }` (newPassword 8–200, только парольные аккаунты) | `{ user: BackendAuthUser, accessToken? }` → `AuthUser` + свежий accessToken в сессию (F3) |
| `POST /auth/password-set` (O2) | `{ newPassword }` (8–200, только passwordless-гость) | `{ user: BackendAuthUser, accessToken? }` → `AuthUser` (`hasPassword=true`) + свежий accessToken (F3: `emailVerified=true` без ожидания refresh) |

**T14.8 (TTL-контракт)**: `BackendTokenPayload.expiresIn?: number` — срок жизни
access-токена в СЕКУНДАХ (backend env `JWT_ACCESS_TTL`, дефолт `'15m'` = 900);
присутствует в ответах login/register/customer-register/otp-verify/refresh.
`expiresAt` строится из него (`buildSession`, refresh в `interceptors.ts`);
отсутствует у старых бэков → фолбэк `DEFAULT_ACCESS_TTL_SECONDS = 900`
(`mappers.ts`, равен дефолту backend).

Профиль (B1–B3): `BackendAuthUser` несёт `phone: string | null` и
`hasPassword: boolean` (аккаунт С паролем; false — passwordless-гость); в
домене `AuthUser` те же поля (`mapAuthUser` нормализует отсутствующий
phone → null). Ошибки `PATCH /auth/me`: 422 (пустое тело), 401 (смена
email/phone у аккаунта С паролем без верного `currentPassword`), 409
CONFLICT с `details.field = 'email' | 'phone'` (email/phone занят глобально).
Mock-паритет: `authRepository.updateProfile` повторяет те же правила (демо-
аккаунты `owner@`/`manager@example.local` + зарегистрированные клиенты —
«занятые»; mock-пароль — любой непустой) и обновляет cookie-сессию.

Аватар (O1): `BackendAuthUser.avatarUrl` маппится в `AuthUser.avatarUrl`
(отсутствие поля или null → null); страница `/client/profile` показывает img
или круг с инициалами (`initials`) и загружает файл в режиме редактирования.
Ошибки `POST /auth/avatar`: 415 FILE_TYPE_INVALID (вне whitelist/magic bytes),
413 FILE_TOO_LARGE (>5 МБ), 422 VALIDATION_ERROR (нет файла). Mock-паритет
`authRepository.uploadAvatar` проверяет MIME и размер (magic bytes в mock не
эмулируются), хранит data URL в cookie-сессии и реестре `mock-avatars`
(sessionStorage) — `me()` накладывает аватар из реестра, если data URL не
влез в cookie.

Пароли (O2): `/client/profile` — секция «Безопасность» с единой формой:
у парольного аккаунта — «Сменить пароль» (`currentPassword` + `newPassword`),
у гостя — «Установить пароль» (`newPassword`). Клиентская валидация
(`utils/password-validation.ts`) зеркалит 8–200 символов; ошибки ApiError
маппятся: 401 → под текущим паролем, 422 (zod `details.issues` / бизнес-
сообщение backend) → под новым или в общий блок. Оба экшена store после
успеха сохраняют свежий `accessToken` из ответа в сессию и вызывают
`refreshUser()`. Mock-паритет (`authRepository.changePassword`
/ `setPassword`) сверяет текущий пароль клиента, переключает `hasPassword`
при установке, обновляет cookie-сессию и гасит чужие токены пользователя
в реестре (аналог гашения чужих refresh-семей на backend), а также прежние
reset-токены пользователя (F2).

OTP и Telegram (R1.2b/c): вход по коду — `OtpLoginForm` в `/client/login`
(переключатель «По коду») и опциональный блок в checkout; запрос →
канал telegram привязанному аккаунту, иначе email; повторная отправка —
таймер 60 с. `authApi.otpRequest/otpVerify` (+ store-экшены), типы
`OtpRequestRequest/Result`, `OtpVerifyRequest` в `types/domains/auth.ts`.
Привязка Telegram — `TelegramLinkBlock` в профиле клиента и настройках
тенанта: статус, ссылка `t.me/…?start=…` + локальный QR (`qrcode`), отвязка;
в mock-режиме есть кнопка симуляции `/start`. Mock-паритет:
`authRepository.otpRequest/otpVerify/telegramLink/Status/Unlink/ConsumeMock`
(sessionStorage) повторяет коды 401/422/429 и одноразовость токенов.


### Тенант (`endpoints/tenants.ts`, `endpoints/platform.ts`)

| Метод и путь | Назначение |
|---|---|
| `GET /tenant/info` | публичная инфа точки (`BackendTenantInfo`) |
| `PATCH /tenant/settings` | настройки точки (TODO #5 — см. ниже) |
| `GET /platform/tenants?pageSize=100` | список тенантов (SUPER_ADMIN); строки несут `ordersCount30d` (number) и `revenue30d` (строка рублей) — живая агрегация последних 30 дней без отменённых заказов; `mapTenantSummary` → `TenantSummary` |
| `POST /platform/tenants` | F-SA1: создание тенанта (SUPER_ADMIN). Запрос `CreateTenantRequest`: `{ name, slug, plan: FREE\|BASIC\|BUSINESS\|PREMIUM, ownerName?, ownerEmail?, ownerPassword? }` (паритет zod `createTenantSchema`; владелец создаётся только с `ownerEmail`). Ответ `BackendCreateTenantResponse` → `{ tenant, ownerUserId, temporaryPassword }` (`temporaryPassword` — только когда `ownerEmail` без `ownerPassword`). 409 — занятый slug. Mock-паритет: `platformRepository.createTenant` → `tenantRepository.create` (`MockApiError(409)`), аудит `tenant.created`, нулевая статистика 30д у новых тенантов |
| `GET /platform/tenants/:id` | один тенант |
| `PATCH /platform/tenants/:id/status` | `{ status }` — активация/блокировка; backend-enum `ACTIVE\|SUSPENDED\|CANCELLED` (PENDING не принимается — frontend-кнопка `pending` disabled, F-SA2). Mock-паритет: аудит-запись `tenant.suspended`/`tenant.updated` |
| `PATCH /platform/tenants/:id/plan` | `{ plan: FREE\|BASIC\|BUSINESS\|PREMIUM }`. Mock-паритет (F-SA2): `paymentRepository.changePlan` пишет тариф и в `tenants.planId`, и в подписку (как backend `tenants.changePlan`), аудит `plan.changed` (`from`/`to`); карточка тенанта после смены тарифа перечитывается |

### Платформенные пользователи (`endpoints/platform.ts`, F-SA4 / backend B-SA1)

Страница `/platform/users`: кросс-тенантный список `public.users` (строка
`BackendPlatformUserRow` → `PlatformUser` через `mapPlatformUserRow`; role —
backend-enum `user_role` как есть: SUPER_ADMIN/TENANT_OWNER/MANAGER/STAFF/COURIER/CUSTOMER).

| Метод и путь | Назначение |
|---|---|
| `GET /platform/users` | `?tenantId=`, `?role=`, `?isActive=true\|false`, `?search=` (≤200), `page`/`pageSize` (страница: 1/100). 422 — невалидный query |
| `PATCH /platform/users/:id/role` | `{ role: TENANT_OWNER\|MANAGER\|STAFF\|COURIER }` (SUPER_ADMIN/CUSTOMER платформой не выдаются). 404; 409 — своя роль; 409 — понижение последнего активного владельца точки |
| `PATCH /platform/users/:id/status` | `{ isActive }`. 404; 409 — своя деактивация; 409 — последний владелец; деактивация гасит refresh-семьи |
| `POST /platform/tenants/:id/owner` | `{ name (1–200), email, password? (≥8) }` → `{ user, temporaryPassword }` (пароль генерирует платформа, когда не задан). 404 — тенант; 409 — email занят (`details.field='email'`); 409 — у точки уже есть активный владелец |
| `POST /platform/staff/invite` | `{ tenantId, role: MANAGER\|STAFF\|COURIER, email?, phone? }` → `{ code, role, expiresAt }` (код одноразовый, TTL 7 дней). 404 — тенант; 409 — контакт зарегистрирован (`details.field`) |

Mock-паритет (F-SA4): `platformRepository.listUsers/changeUserRole/setUserStatus/
createOwner/inviteStaff` — сид пользователей тенантов + админ/клиент, те же
инварианты (409 self/last-owner, 409 email с `details.field`, 422 без контакта),
аудит `user.role_changed`/`user.deactivated`/`user.reactivated`/`owner.created`/
`staff.invited`. UI: фильтры (тенант/роль/статус/поиск), inline-смена роли,
ConfirmDelete для статуса, модалки «Создать владельца»/«Инвайт сотрудника»
(`PlatformOwnerForm`, `PlatformStaffInviteForm`).

### Меню (`endpoints/menu.ts`)

- `GET /menu` — публичное меню: категории с вложенными товарами и группами
  модификаторов (`BackendMenuCategory[]`). Все выборки (категории, товары,
  фильтр/поиск, товар по slug) строятся **на клиенте** из этого ответа.
  Frontend кэширует ответ: TTL 30 с + дедуп in-flight, ключ — tenant slug.
- Иконки (`icon`): категория и товар несут `icon: string | null` (format
  iconify `collection:name`, ≤64 символов) и в публичном меню, и в админ-строках.
  У домена `Category` поле `imageUrl` **удалено** — backend его никогда не отдавал
  (мёртвое поле); у `Product.imageUrl` (фото) всё осталось как было, но загрузка
  фото теперь идёт через реестр файлов `/tenant/files/upload` (`ImagePicker`,
  фаза 4) — старый endpoint `/admin/menu/uploads` удалён.
- Офлайн-subset (`app/assets/icons/*`, `npm run icons:subset`) — единственный
  источник рендера витрины: `AppIcon` → `resolveIconName` → subset или
  `DEFAULT_ICON` (`fluent-color:food-24`), без сетевых запросов. O3 добавляет
  «Расширенный поиск» только в админ-`IconPicker` и только при
  `isMockMode() === false`: `GET https://api.iconify.design/search?query=…&prefixes=fluent-emoji,fluent-emoji-flat,noto&limit=64`
  (debounce 300 мс, отмена предыдущего запроса через `AbortController`) и превью
  `https://api.iconify.design/{prefix}/{name}.svg` в `<img>`. Это **бесплатный
  публичный API**; для продакшена можно поднять self-hosted Iconify API и заменить
  `ICONIFY_API_BASE` в `app/utils/iconify-api.ts`. Выбранное имя — тот же формат
  `prefix:name`; если его нет в subset, пикер предупреждает, что витрина покажет
  `DEFAULT_ICON`, и предлагает добавить имя в `scripts/build-icons.mjs` (без автозаписи).
  В mock-режиме тумблер скрыт и e2e/mock не затронуты.
- Админ-CRUD меню (staff-JWT + `X-Tenant-Slug`). Ответы — сырые drizzle-строки
  (`BackendAdmin*Row`, camelCase; цены — копейки), домен собирают мэпперы.
  Тела — `*PayloadToBody` из `mappers.ts` (`null` description/imageUrl →
  поле omit'ится, `oldPriceKopecks: null` — очищает старую цену;
  `icon` всегда уходит: строка — установить, `null` — очистить).
  Формат `icon` здесь не валидируется — валидация будет в форме (A6).

| Метод и путь | Тело / ответ |
|---|---|
| `GET /admin/menu/categories` | список `BackendAdminCategoryRow[]` (в т.ч. `icon`) |
| `POST /admin/menu/categories` | `{ name, slug, description?, sortOrder, isActive, icon }` (`icon`: строка `collection:name` или `null`) → 201, строка; битый формат → 422 |
| `PATCH /admin/menu/categories/:id` | partial-тело (full проходит); `icon`: отсутствует — не менять, `null` — очистить, строка — установить |
| `DELETE /admin/menu/categories/:id` | `{ id, deleted }`; категория с товарами → 409 |
| `GET /admin/menu/products` | список `BackendAdminProductRow[]` (в т.ч. `icon`) |
| `POST /admin/menu/products` | `{ categoryId, name, slug, description?, priceKopecks, oldPriceKopecks, imageUrl?, imageId?, icon, preparationTimeMin, weightGrams, calories, isAvailable, sortOrder, tags }` → 201, строка; `oldPriceKopecks ≤ priceKopecks` → 422; дубль slug → 409 `{slug}`; `imageId`: uuid свежего файла из реестра (backend резолвит в URL живого файла; нет/чужой/удалён → 422 `{imageId}`) |
| `PATCH /admin/menu/products/:id` | partial-тело → строка; `imageId`: отсутствует — фото не менять, `null` — очистить, uuid — установить |
| `DELETE /admin/menu/products/:id` | `{ id, deleted }` |
| `PUT /admin/menu/products/:id/availability` | `{ isAvailable }` (стоп-лист = инверсия доступности) |
| ~~`POST /admin/menu/uploads`~~ | **удалён** (фаза 4): загрузка фото — через `/tenant/files/upload`; старый ответ `{ url }` является подмножеством `FileRecord` (см. «Файлы» ниже) |
| `POST /admin/menu/products/:id/modifiers` | `{ name, isRequired, maxSelect }` → **агрегат** `{...modifier, options: []}` |
| `PATCH /admin/menu/modifiers/:id` | `{ name?, isRequired?, maxSelect?, sortOrder? }` → агрегат `{...modifier, options: [...]}`; `maxSelect` ниже числа дефолтных опций → 422 `{modifierId, maxSelect, defaults}` |
| `DELETE /admin/menu/modifiers/:id` | `{ id, deleted }` |
| `POST /admin/menu/modifiers/:id/options` | `{ name, priceDeltaKopecks, isDefault, sortOrder? }` → агрегат `{...modifier, options: [...]}` (включая новую); лимит дефолтов → 422 |
| `PATCH /admin/menu/modifiers/:id/options/:optionId` | partial-тело → агрегат `{...modifier, options: [...]}`; лимит дефолтов → 422 |
| `DELETE /admin/menu/modifiers/:id/options/:optionId` | `{ id, deleted }` |

- После **любой** мутации frontend вызывает `invalidateMenuCache(tenantSlug)` —
  публичный кэш `GET /menu` сбрасывается, витрина подхватывает изменения
  при следующей загрузке. Backend параллельно инвалидирует свой Redis-кэш
  (outbox `menu.updated`).

### Файлы (`endpoints/files.ts`)

Реестр файлов тенанта (фаза 4; backend `/tenant/files*`, RBAC
TENANT_OWNER/MANAGER — страница `/admin/files` закрыта rbac-миддлварей).
Запись — `FileRecord` (`mapFileRecord`; внутренний ключ хранилища не
наружу): `{ id, category, url, contentType, sizeBytes, originalName, createdAt }`.
Категории — энум `menu/avatar/logo/banner/other` (`FILE_CATEGORIES` в
`app/types/domains/files.ts`).

| Метод и путь | Тело / ответ |
|---|---|
| `GET /tenant/files` | опциональный query `category` → `FileRecord[]` (новые первые; backend отдаёт ≤500) |
| `GET /tenant/files/usage` | `{ usedBytes, fileCount }` (основа квоты тенанта, фаза 5) |
| `POST /tenant/files/upload` | multipart-поле `file` (jpeg/png/webp ≤5 МБ, magic bytes на backend) + query `category` → 201 `FileRecord`; 413 FILE_TOO_LARGE, 415 FILE_TYPE_INVALID, 422 (категория вне энума; квота — STORAGE_QUOTA_EXCEEDED `{usedBytes, maxBytes, attemptedBytes}`, фаза 5) |
| `DELETE /tenant/files/:id` | `{ deleted: true }` (на backend soft-delete + outbox `file.deleted` → очистка провайдера) |

Backend также отдаёт `GET /tenant/files/:id` (одна запись, 404 при отсутствии) —
frontend его не вызывает. Загрузка фото в форме товара — через `ImagePicker`
(`filesApi.upload`, категория `menu`): форма владеет `imageUrl`/`imageId`, при
сабмите `imageId` уходит в тело (undefined — фото не менять, null — очистить,
uuid — backend резолвит в URL живого файла). Mock — `filesRepository`
(sessionStorage `sp_mock_files_v1`, data URL, паритет 413/415/422).

Квота хранилища (фаза 5): у тенанта `maxStorageBytes` (дефолт 1 ГиБ, 0 =
безлиммит) — read-only поле ответа настроек (`BackendSettings`; PATCH не
принимает). Превышение при загрузке → 422 STORAGE_QUOTA_EXCEEDED; mock
паритет — `DEFAULT_STORAGE_QUOTA_BYTES` в `filesRepository` (usage — сумма
живых файлов тенанта из реестра). UI квоту не показывает (только сводку
`files-usage`: занято/файлов).

### Заказы (`endpoints/orders.ts`)

| Метод и путь | Заметки |
|---|---|
| `GET /orders?status=&page=&pageSize=100` | staff; полный список (`ordersApi.list`) ходит по страницам (`meta.hasMore`), потолок 50 страниц |
| `GET /orders?status=&page=&pageSize=20` | staff; **одна страница** (`ordersApi.listPage`, R3-2 — server-driven пагинация админки): один запрос, `meta {page,pageSize,total,totalPages?,hasMore}`; backend может не отдавать `totalPages` — frontend считает из `total/pageSize`. Mock: `orderRepository.listPage` (slice + та же meta) |
| `GET /orders/:id` | гость: `?token=<customerAccessToken>`; при 403 frontend ретраит с токеном из localStorage `sp_order_token_<id>` |
| `POST /orders` | обязателен `Idempotency-Key`; ответ может нести `customerAccessToken`; тело дополнительно несёт `promoCode`, `scheduledAt` (ISO-8601 UTC, окно +15 мин … 7 дней), `tableId`/`tableLabel` (QR-стол), `deliveryAddress {text, lat?, lon?}` — пустые/blank значения в тело не кладутся (`toCreateOrderBody`) |
| `POST /orders/:id/cancel` | `{ version }` — оптимистичная блокировка |
| `PATCH /orders/:id/status` | `{ status, version }` — только активные статусы; frontend сам подтягивает `version` через GET, если не передан |

Ответ заказа (T07, аддитивно — backend всегда возвращает): `scheduledAt`
(ISO-8601|null), `tableId`/`tableLabel` (QR-стол; label — из БД, авторитетный),
`promoCode` (факт погашения промокода). `mapOrder` переносит их в доменный
`Order` (`scheduledAt`/`tableId`/`tableLabel` опциональны — старый backend без
полей даёт `null`); страница `/client/orders/:id` показывает непустые значения:
`order-scheduled-at`, `order-table-label`, `order-promo-code`. Mock-зеркало:
`orderRepository.create` кладёт `scheduledAt`/`tableId`/`tableLabel` из checkout.

### Топ-5: промо/отзывы/QR-стол/гео/предзаказ

- Промокоды (`endpoints/promotions.ts`): `POST /tenant/promotions/validate`
  `{code, subtotalKopecks, deliveryFeeKopecks}` → `{valid, code, promotionId,
  promoCodeId, type, discountKopecks}`; невалидный код → 422 с русским
  `message` (mock: `promotionRepository`, ставки из единого `PROMO_RATES`).
  `useCheckout` валидирует до POST; скидка фиксируется в cart, код уходит
  в `POST /orders.promoCode`.
- Отзывы (`endpoints/orders.ts` → `ordersApi.submitReview`):
  `POST /tenant/reviews` `{orderId, rating 1–5, text?, customerName?,
  orderAccessToken?}` — лента отзывов точки (не рейтинг курьера: legacy
  `POST /tenant/orders/:id/rating`). Гостевой заказ требует токен заказа
  (`?token=`/localStorage). Карточка на `/client/orders/:id` — звёзды +
  необязательный текст (`canReviewOrder`: любой `completed`). Mock:
  `orderRepository.addReview`.
- QR-стол (`endpoints/tables.ts`, `stores/table.ts`):
  `GET /tenant/tables/qr/:token` (публичный, tenant из `X-Tenant-Slug`) →
  `{tableId, label}`; невалидный/неактивный токен → 404. QR-ссылка backend'а:
  `/client/menu?tenant=<slug>&table=<token>` — страница меню резолвит токен,
  показывает баннер (`table-banner`) и пробрасывает `tableId`/`tableLabel`
  в заказ (store переживает клиентскую навигацию). Mock: `tableRepository`
  (любой непустой токен → «Стол 7»).
- Гео-подсказки (`endpoints/geo.ts`): `GET /geo/autocomplete?q=&limit=`
  (публичный) → `{data: [{label, lat, lon}]}`; q<2 → `[]`, сбой Photon → `[]`.
  `AddressAutocomplete` (debounce 350 мс) в checkout: выбор ставит подпись +
  координаты (`deliveryLat`/`deliveryLon` в тело заказа), ручной ввод
  сбрасывает координаты. Mock: `geoRepository` (детерминированный
  демо-справочник, офлайн).
- Предзаказ ко времени (`utils/schedule.ts`, `ScheduleSelector.vue`):
  пресеты «как можно скорее»/+30 мин/+1 ч/+2 ч/+4 ч (зеркало Flutter
  `schedule_slot.dart`); «как можно скорее» → `scheduledAt` отсутствует.

### Кухонная очередь (`endpoints/queue.ts`)

- `GET /tenant/queue` — вся очередь (`BackendQueueEntry[]`); фильтр по станции
  — клиентски.
- `POST /tenant/queue/:orderId/advance` — «Начать»; ответ — полная очередь.
- `POST /tenant/queue/:orderId/complete` — «Выдан»; ответ — полная очередь.

### Персонал (`endpoints/staff.ts`, R1.3b)

- `GET /tenant/staff`, `POST /tenant/staff/invite`, `POST /tenant/staff/accept`,
  `PATCH /tenant/staff/:id/role`, `POST /tenant/staff/:id/deactivate|reactivate` —
  контракт backend R1.3a. Страница `/admin/settings/staff` (OWNER — мутации,
  MANAGER — read-only), приглашение принимается на `/admin/accept-invite?code=…`
  (открытая страница, имя + пароль min 8). Mock `staffRepository` повторяет
  одноразовость инвайта, RBAC, уникальность и защиту последнего OWNER.

### Мои заказы (`pages/client/orders/*`)

- Р1.4a: кнопка «Повторить» (`reorder-{orderId}`) в списке и детали: снапшот
  позиций сопоставляется с актуальным меню по `productId` (fallback — имя),
  цены/модификаторы берутся из текущего меню, недоступные позиции пропускаются
  с тостом, при изменении цены — отдельный тост. Чистая функция — `app/utils/reorder.ts`,
  композебл `useReorder` (tenant guard: заказ другой точки не добавляется).

- R1.5b: «Отменить заказ» (`order-cancel-{orderId}`) в списке/детали — только
  для `created`/`accepted` в окне 5 минут (backend R1.5a). Форма причины
  (`order-cancel-reason-*` / `order-cancel-confirm-*`) с маппингом 404/409/422;
  после успеха статус/version обновляются в store и детали. Guest-токен из
  `?token=`/localStorage пробрасывается в `cancelByCustomer`. Чистые правила —
  `app/utils/order-cancel.ts`, mock-паритет — `orderRepository.cancelByCustomer`.

### Избранное и адреса (`endpoints/favorites.ts`, `endpoints/addresses.ts`, R1.4c)

- `GET/POST/DELETE /client/favorites` + `GET/POST/PATCH/DELETE /client/addresses`
  (бэкенд R1.4b). ♡ на `ProductCard` — оптимистичный toggle с откатом при ошибке;
  разделы профиля `profile-favorites`/`profile-addresses` (CRUD, лимит 10);
  checkout — `checkout-address-picker` (подстановка текста адреса) и
  `checkout-address-save` (сохранение после оформления). Stores tenant-scoped
  (сброс при смене сессии/тенанта), mock-репозитории в sessionStorage.

### Доставка (`endpoints/delivery.ts`)

- `GET /tenant/couriers` — курьеры (`BackendCourierRow[]`); K1-фильтр `?approval=PENDING|APPROVED|REJECTED|BLOCKED`.
  K1-поля строки: `approval`, `transportType`, `workReady`, `workZone` (GeoJSON Polygon, `unknown` → `parseGeoPolygon`),
  `zoneUpdatedAt`, `blockedReason`, `approvedAt`; legacy-ряд без `approval` → `approved` (бэкфилл 019).
- `POST /tenant/couriers/:id/approve|reject|block|unblock` — решения допуска
  (`{ reason? }`; reject/block требуют причину — backend 422). approve/reject — OWNER+MANAGER,
  block/unblock — только OWNER (web-страница скрывает кнопки по роли). Ответ — обновлённый
  элемент справочника. Страница `admin/delivery/couriers`: вкладки Заявки/Активные/Заблокированные
  (rejected показывается во «Заблокированных» с причиной) + карта зон `CourierZonesMap`
  (Leaflet+OSM, mock — SVG-схема; переключение «зоны курьеров» ↔ «зона доставки точки»
  из `tenant_settings.delivery_zone`).
- `GET /tenant/delivery` — назначения (`BackendDeliveryRow[]`).
- `POST /tenant/delivery/:id/assign` — `{ courierId }`; `:id` — id задания
  доставки (frontend находит его по `orderId` через GET /tenant/delivery).
- `PATCH /tenant/delivery/:id/status` — `{ status: PICKED_UP|DELIVERING|DELIVERED }`.

### Живая геопозиция курьера (`endpoints/courier.ts`, `endpoints/delivery.ts`, R1.1d)

- `courierApi.publishLocation(deliveryId, {lat,lon})` → `POST /courier/delivery/:id/location`
  (backend R1.1c); кабинет отправляет координаты через `navigator.geolocation.watchPosition`
  после явного включения курьером (`courier-location-toggle`), с интервалом ≥5 с
  (троттл `COURIER_LOCATION_THROTTLE_MS = 5000`, паритет с backend — C10).
- Socket-публикация `courier:location` ожидается ack `courier:location:ack {deliveryId, ok}`
  от гейтвея `/staff`: без ack за 5 с UI показывает «позиция не подтверждена сервером»
  (`courier-location-unconfirmed`, F11/C6); backend ack пока не реализован (отдельный репозиторий).
  См. `docs/realtime.md` → «Публикация геопозиции курьера».
- `deliveryApi.getCourierLocation(orderId, token)` → `GET /tenant/orders/:orderId/courier-location`
  (guest-токен); страница заказа показывает схематичную карту с маркером
  (`courier-location-panel`/`-marker`) и обновляет точку по realtime `courier:location`
  из комнаты `order:{id}`. Смена тенанта сбрасывает точку. Mock-паритет — общий
  стор `data/courier-locations.ts` (sessionStorage).

### Курьерский кабинет (`endpoints/courier.ts`, R1.1b)

- `GET /courier/delivery` — свои задания + свободные WAITING (`BackendDeliveryRow[]` → `CourierTask[]`).
- `GET /courier/delivery/:id` — деталь своего назначения (+ `history`); чужая → 404.
- `POST /courier/delivery/:id/accept` — принять свободное задание (204/201 по backend).
- `PATCH /tenant/delivery/:id/status` — цепочка курьера `assigned→picked_up→delivering→delivered`.
- `GET /courier/earnings?from&to` — `{ deliveriesCount, totalTariff, totalTips, total, period }` (строки → копейки в домене).

Роль `courier` отдельна (backend `COURIER`); зона `/courier` защищена глобально +
`rbac: ['courier']`, не-курьер → `/courier/login`. Realtime: курьер на `/staff`
(плагин подключает роль `courier`), события `delivery:*` перезагружают ленту.
Mock: `courierRepository` (sessionStorage) — паритет accept/цепочки/earnings/404.

### Курьерская подсистема — реестр волн K1–K7 (план, backend-канон)

Канонические реестры — backend `docs/courier-system.md` (машина состояний, диспетчеризация,
журнал, нормы), `docs/api-contract.md` §«Курьерская подсистема» (эндпоинты),
`docs/realtime.md` §«Курьерская подсистема» (события), `docs/courier-env.md` (env).
Аддитивно; web-зеркала (endpoints + типы + mock) добавляются в каждой волне K1–K7:

- courier: `POST /courier/register`, `GET /courier/profile`, `PUT /courier/zone`,
  `POST /courier/ready`, `GET /courier/offers`, `POST /courier/offers/:id/accept|decline`,
  `POST /courier/deliveries/:id/pickup|depart|arrive|confirm|cancel|incident`,
  `GET /courier/deliveries/active|history`, `GET /courier/stats`;
- tenant: `GET /tenant/couriers?approval=…`, `POST /tenant/couriers/:id/approve|reject|block|unblock`,
  `GET /tenant/couriers/:id/journal|stats`, `GET /tenant/delivery/:id/journal|pickup-code`,
  `POST /tenant/delivery/:id/arbitrate|requeue`, `GET /tenant/analytics/couriers`;
- client: `GET /client/orders/:id/delivery`, `POST /client/orders/:id/confirm-delivery`,
  `POST /client/orders/:id/dispute`.

Web-курьер остаётся PWA на браузерной геолокации (решение №3); presence-событие
`courier:presence` и офферы придут на существующий `/staff`-стор (`app/stores/realtime.ts`).

### Платежи и подписки (`endpoints/payments.ts`)

- `GET /payments` — платежи точки (`BackendPaymentResponse[]`).
- `POST /payments` — `{ orderId, method: 'CARD' }` + `Idempotency-Key`;
  **S2 (backend)**: гость обязан передать `?token=` — сохранённый
  customerAccessToken заказа (`readOrderToken`, localStorage `sp_order_token_*`),
  иначе backend отвечает 403; персонал авторизуется JWT. Mock-паритет не меняется
  (mock не проверяет токены — витрина работает как раньше).
- `GET /platform/subscriptions` — подписки (`BackendSubscriptionRow[]`;
  аддитивно `id` — B-SA2, для `:id` в PATCH/POST ниже).
- F-SA5 (контракт B-SA2):
  - `GET /platform/invoices?tenantId=&status=PENDING|PAID|VOID&page/pageSize` —
    инвойсы (`BackendInvoiceRow[]`; `amount` — строка рублей → копейки через `toCents`).
  - `POST /platform/subscriptions/:id/renew` — период +30 дней от
    `max(now, currentPeriodEnd)`, статус ACTIVE, создаётся PENDING-инвойс
    периода (provider `mock`); ответ — строка подписки.
  - `PATCH /platform/subscriptions/:id/status` — `{ status: ACTIVE|PAST_DUE|CANCELLED }`;
    даты не трогает; CANCELLED у подписки НЕ отменяет тенант; ответ — строка подписки.
- Смена тарифа: `PATCH /platform/tenants/:id/plan` + перечитывание строки
  подписки из `/platform/subscriptions` (backend plan-мутация отражается и в
  подписке; `id` сохраняется — стор патчит поля, не заменяет строку).
- Методы оплаты и тарифы — статика frontend (не backend-вызов): методы —
  `staticPaymentMethods`, тарифы — константа `PLAN_PRICES` (зеркало backend).
- Mock-паритет (F-SA5): `paymentRepository` — сид инвойсов (demo-shaurma
  2 PAID + 1 PENDING, costroma-grill 1 PENDING, provider `mock`), фильтры
  `listInvoices`, `renewSubscription` (+30 дней + PENDING-инвойс),
  `changeSubscriptionStatus` (только статус); renew/status через
  `platformRepository` (аудит `subscription.renewed`/`subscription.status_changed`).

### Уведомления (`endpoints/notifications.ts`)

- `GET /notifications?limit=50` — журнал точки (staff). Мутаций нет:
  markRead/markAllRead в real-режиме бросают ошибку, стор помечает локально.

### Аналитика (`endpoints/analytics.ts`)

- `GET /tenant/analytics/orders?days=30` — дневные строки `BackendDailyStats`
  (desc). Дашборд, выручка и top-products агрегируются на клиенте.
- `GET /platform/analytics` — строки по всем тенантам (`BackendPlatformStats[]`).
- Ad-funnel: backend-эндпоинта нет (PREMIUM-фича, 403) — frontend отдаёт пустую воронку.

### Реклама (`endpoints/ads.ts`)

| Метод и путь | Назначение |
|---|---|
| `GET /ads?placement=&sessionId=` | слот-кампании витрины (`BackendSlotAd[]`); `sessionId` — стабильный id из localStorage `sp_ad_session` (SSR — `'ssr-fallback'`) |
| `GET /tenant/ads` | кампании тенанта (обязателен `X-Tenant-Slug`) |
| `GET /platform/ads` | кампании платформы |
| `POST /ads/impressions` | `{ creativeId, sessionId }` |
| `POST /ads/clicks` | `{ creativeId, sessionId }` |
| `POST /platform/ads` | создание кампании (F-SA7, SUPER_ADMIN): `CampaignCreateRequest` → строка кампании (`mapAdRow`) |
| `PUT /platform/ads/:id` | пауза/возобновление (F-SA7): тело `{ isActive }` → строка кампании |
| `DELETE /platform/ads/:id` | удаление кампании (F-SA7) → `{ id, deleted: true }`; аудит `campaign.deleted` (backend; create/update не аудируются) |
| `GET /platform/ads/stats` | агрегат показов/кликов/CTR по всем кампаниям (F-SA7/B-SA4): `CampaignStatsRow[]`, ctr — 2 знака |
| `POST /platform/ads/:id/creatives`, `DELETE /platform/ads/:id/creatives/:creativeId` | креативы кампании (B-SA4): frontend-потребителя нет — не зеркалены (UI вне объёма F-SA7) |

### Платформа — шаблоны уведомлений (`endpoints/platform.ts`)

| Метод и путь | Назначение |
|---|---|
| `GET /platform/notification-templates` | список шаблонов (F-SA8, паритет B-SA4′): `NotificationTemplateRow[]`, сортировка по slug |
| `POST /platform/notification-templates` | создание: `NotificationTemplateCreateRequest` (`isActive` опционален, backend ставит `true`); 409 — slug занят (`details.field: 'slug'`), 422 — невалидные поля |
| `PATCH /platform/notification-templates/:id` | частичное обновление `NotificationTemplateUpdateRequest`; смена slug — с проверкой занятости (409); `updatedAt` проставляет backend (триггера нет) |
| `DELETE /platform/notification-templates/:id` | удаление → `{ id, deleted: true }`; потребитель `send()` деградирует — шаблон пропускается с warn-логом |
| `GET /platform/notification-templates/:id` | одиночная строка: UI-потребителя нет (список покрывает) — не зеркалируется |

- Строка: `{id, slug, titleTemplate, bodyTemplate, channels, isActive, createdAt, updatedAt}` — даты ISO-строки (backend мапит `toISOString`); каналы — НЕпустой массив `PUSH | EMAIL | SMS` без дублей (SMS — легаси-значение: канал выключен, сообщения только логируются).
- Валидация (паритет zod-backend, `dto/platform-templates.dto.ts`): slug `^[a-z0-9][a-z0-9_-]{0,99}$`, title 1–200, body 1–5000.
- Аудит (backend, семантический): `template.created/updated/deleted`, entityType `template`, entityId = id, tenantId — null (шаблоны глобальны).

### Платформа — аудит (`endpoints/platform.ts`)

- `GET /platform/audit?limit=100` — журнал аудита (`BackendAuditRow[]`).

### Realtime (socket.io, `app/services/realtime/` + `app/stores/realtime.ts`)

Контракт — `backend/docs/realtime.md`; frontend-слой реализован (этапы 2–3 плана
верификации). Кратко:

- **Скоупы**: `/staff` (tenant_owner/manager, staff-JWT), `/platform`
  (platform_admin, JWT), `/client` (гость `{tenantSlug, orderId, orderToken}`
  или CUSTOMER-JWT). Origin — из `apiBaseUrl` (без пути `/api/v1`).
- **Heartbeat**: сервер шлёт `hb:ping {seq}` каждые 15 с — фабрика обязана
  ответить `hb:ack {seq}` (иначе сервер кикнет после 2 пропусков).
- **Resync**: все live-пayload'ы несут `sequence`; стор запоминает максимум
  (localStorage: `sp_rt_seq_staff`, `sp_rt_seq_platform`,
  `sp_rt_seq_client_<orderId>`) и после реконнекта шлёт `sync:resume {sequence}`.
  Курсор staff сбрасывается при смене тенанта.
- **error:auth**: сокет закрывается окончательно, стор пробует
  `POST /auth/refresh` и один ретрай со свежим токеном.
- **Consumers**: `client/orders/[id].vue` (`order:status_changed`,
  `order:queue_position`, `payment:paid`), `QueueBoard.vue` (`queue:updated`,
  debounce 300 мс), `admin/orders/index.vue` (`order:created`, debounce 500 мс).
- Mock-режим: realtime полностью выключен (`plugins/realtime.client.ts` +
  no-op в действиях стора).

## Что нужно от backend в первую очередь

1. Auth (login/register/customer-register/refresh) + RBAC-роли (`client`,
   `tenant_owner`, `tenant_manager`, `platform_admin`).
2. Tenant resolution: заголовок `X-Tenant-Slug` на всех тенантных запросах.
3. Меню (`GET /menu`, stop-list availability).
4. Заказы + очередь + доставка (idempotency, version-блокировка, guest-token).
5. Трекинг рекламы (impressions/clicks + сессии).

## TODO — требования к backend

1. **GET /tenants/:slug/orders/my** — список заказов клиента (свои заказы
   авторизованного клиента и/или по гостевому токену). Сейчас GET /orders —
   staff-only, поэтому «Мои заказы» в real-режиме рендерятся из локального
   реестра sp_my_orders:<tenantSlug> (см. app/services/orders/my-orders-registry.ts),
   статус подтягивается через GET /orders/:id. После появления эндпоинта —
   заменить реестр на серверный список.
2. **Idempotency-Key** на POST /orders — защита от двойного списания при
   ретраях (frontend генерирует ключ в замыкании useCheckout, backend должен
   уважать его: повтор с тем же ключом — тот же заказ).
3. **refresh-token rotation + httpOnly cookie** (BFF) — см. docs/security.md.
4. **Гостевой трекинг** — уже есть: GET /orders/:id?token=<customerAccessToken>;
   токен сохраняется в localStorage `sp_order_token_<id>` при создании заказа и
   принимается из URL `?token=` на странице заказа.
5. **PATCH /tenant/settings** — полный patch настроек тенанта (см.
   `endpoints/tenants.ts` → `updateSettings`). Модель `BackendSettings` уже
   домена, но покрывает не всё: нет `heroImageUrl`/`themeMode`, email поддержки,
   нескольких зон доставки и адреса самовывоза. Real-ветка сейчас отправляет
   подмножество (`logoUrl`, `colors.primary/accent`, `workingHours`,
   `deliveryBaseFeeKopecks`, `minOrderKopecks`) — потери полей задокументированы
   здесь; расширить backend-контракт до полного `TenantSettingsPatch`
   (`app/types/domains/tenant.ts`) или дать отдельный settings-эндпоинт.