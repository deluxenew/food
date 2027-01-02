# Mock-данные

Переключение: `NUXT_PUBLIC_ENABLE_MOCKS=true` (по умолчанию) → все
`xxxApi` отдают данные из `app/services/mock/`.

**S10**: в production-сборке (`import.meta.env.PROD`) mock-режим принудительно
ВЫКЛЮЧЕН независимо от флага (`shouldEnableMocks` в `app/services/mock/mockMode.ts`);
попытка включить логируется предупреждением (один раз). Dev/e2e не затронуты.

## Тенанты

| slug | Название | Статус | Тариф |
|---|---|---|---|
| `demo-shaurma` | Демо-Шаурма | active | BUSINESS |
| `costroma-grill` | Кострома Grill | pending | BASIC |

Тарифы — единый backend-enum `FREE/BASIC/BUSINESS/PREMIUM` (F-SA3): мок-планы
`paymentRepository.plans` повторяют `PLAN_PRICES` backend (0 / 990 / 2 490 /
4 990 ₽ в месяц), подписки: demo-shaurma BUSINESS (active), costroma-grill
BASIC (past_due).

## Содержимое

- **categories**: Shawarma, Drinks, Sauces, Combos (у обоих тенантов).
- **products**: Chicken/Spicy Beef/Vegetarian/Pork Shawarma, French Fries,
  Cola 0.5, Iced Tea, Garlic Sauce, Hearty Combo; у `costroma-grill` —
  Grilled Chicken Shawarma, Fruit Compot, Grill Combo.
  У части товаров есть группы модификаторов (Size, Spice level, Extras, Sauce).
  Содержимое меню (категории/товары/модификаторы) — на английском; UI-тексты
  остаются русскими, названия тенантов («Демо Шаурма», «Кострома Гриль») и
  `ads.ts` — русские.
- **orders**: заказы в разных статусах (`created` → … → `completed`,
  `cancelled`), pickup и delivery, с промокодом `SHAWARMA10` (−10%).
- **queue**: кухонная очередь (`waiting`/`preparing`/`ready`/`served`)
  со станциями.
- **couriers**: курьеры со статусами `free`/`busy`/`offline` и K1-допуском
  (`approved`/`pending`/`blocked`: cr-5 и cr-7 — заявки, cr-6 — заблокирован
  с причиной); у cr-1/cr-2 задана демо-рабочая зона. Решения владельца
  (`deliveryRepository.decideCourier`) мутируют in-memory-массив (клиентский
  контекст; `resetCourierFixtures` — для unit-тестов). У зоны `dz-1` тенанта
  demo-shaurma есть полигон (паритет backend-сида `DEMO_DELIVERY_ZONE`).
- **ads**: banner/popup кампании + `my_home_3d` (My Home 3D teaser).
- **analytics**: метрики дашборда, revenue-серии, топ-товары, рекламная воронка,
  платформенный дашборд (MRR, churn, активные тенанты).
- **audit logs**: записи действий платформенного админа.

## CRUD меню в mock-режиме

Админ-CRUD категорий/товаров/модификаторов работает и в mock-режиме:
`menuRepository` мутирует снимок данных и сохраняет его в sessionStorage
под ключом `sp_mock_menu_v1` (per-tab, как `authRepository`). Снимок
гидратируется при импорте модуля; в Node-тестах sessionStorage отсутствует —
персистентность молча выключена.

Особенности SSR: SSR отдаёт дефолты модуля (на сервере sessionStorage нет),
поэтому SSR-страницы витрины (`/`, `/client/menu`, `/client/menu/:slug`)
игнорируют кэш payload в mock-режиме (`getCachedData → undefined`) и
перезапрашивают данные на клиенте — изменения админ-CRUD видны после
полной перезагрузки страницы. Синхронизация между вкладками не достижима
(sessionStorage per-tab).

## Файлы в mock-режиме

`filesRepository` (фаза 4) — реестр файлов тенанта, паритет backend
`/tenant/files`: upload с валидацией (>5 МБ → 413 `FILE_TOO_LARGE`; MIME вне
jpeg/png/webp → 415 `FILE_TYPE_INVALID`), list с фильтром тенанта/категории,
usage (`{usedBytes, fileCount}`), remove (нет/чужой → 404). Снапшот —
sessionStorage `sp_mock_files_v1` (per-tab); в Node sessionStorage нет —
персистентность молча выключена; при квоте sessionStorage запись
gracefully пропускается (data URL крупные). URL файла — **data URL** (в браузере
FileReader, в Node — base64 из `arrayBuffer`). **Демо-данные не сеются**:
файловый менеджер стартует пустым (это проверяет e2e `admin-files`).
`menuRepository.createProduct/updateProduct` резолвят `payload.imageId`
через `filesRepository.resolveUrl` (нет/чужой → 422 `VALIDATION_ERROR`
`{imageId}`) — паритет backend `resolveUrlInTx`.

## Auth в mock-режиме

- Email, начинающийся с `admin@` → роль `platform_admin`.
- Любой другой email → `tenant_owner`, привязанный к `demo-shaurma`.
- Любой непустой пароль (для демо/e2e).

## Как расширять

1. Данные — `app/services/mock/data/*.ts`.
2. Логика — `app/services/mock/repositories/*Repository.ts`
   (там же `simulateLatency()` и `MockNotFoundError`).
3. Endpoint подключает репозиторий при `isMockMode()` — менять
   компоненты/stores не нужно.