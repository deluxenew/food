# Mock-данные

Переключение: `NUXT_PUBLIC_ENABLE_MOCKS=true` (по умолчанию) → все
`xxxApi` отдают данные из `app/services/mock/`.

## Тенанты

| slug | Название | Статус | Тариф |
|---|---|---|---|
| `demo-shaurma` | Демо-Шаурма | active | growth |
| `costroma-grill` | Кострома Grill | pending | starter |

## Содержимое

- **categories**: шаурма, напитки, соусы, комбо (у обоих тенантов).
- **products**: шаурма (chicken/beef-spicy/veggie/pork), fry, cola, iced tea,
  garlic sauce, комбо; у `costroma-grill` — grill-chicken, kompot, combo-grill.
  У части товаров есть группы модификаторов (сыр, соусы, размер).
- **orders**: заказы в разных статусах (`created` → … → `completed`,
  `cancelled`), pickup и delivery, с промокодом `SHAWARMA10` (−10%).
- **queue**: кухонная очередь (`waiting`/`preparing`/`ready`/`served`)
  со станциями.
- **couriers**: курьеры со статусами `free`/`busy`/`offline`.
- **ads**: banner/popup кампании + `my_home_3d` (My Home 3D teaser).
- **analytics**: метрики дашборда, revenue-серии, топ-товары, рекламная воронка,
  платформенный дашборд (MRR, churn, активные тенанты).
- **audit logs**: записи действий платформенного админа.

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