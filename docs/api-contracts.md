# API-контракты (подготовка к backend)

Все контракты описаны в `app/types/domains/*` и повторяются в
`app/services/api/endpoints/*`. Реальный backend должен реализовать те же
пути и схемы, что сейчас отдают mock-репозитории.

## Конвенции

- Деньги — **целые копейки** (`MoneyCents`), никогда float.
- ID — строки; даты — ISO 8601 (`ISODateTime`).
- Ошибки нормализуются в `ApiError` (`app/types/api.ts`):
  `{ code, message, statusCode, details? }`.
- Заголовки: `X-Tenant-Slug` (tenant-контекст), `Authorization: Bearer <token>`.
- Пагинация: `Paginated<T>` (`{ items, total, page, pageSize }`).

## Эндпоинты

| Домен | Методы |
|---|---|
| auth | `POST /auth/login`, `POST /auth/register`, `POST /auth/logout`, `POST /auth/refresh` (placeholder) |
| tenants | `GET /tenants/:slug`, `GET /tenants`, `GET /platform/tenants`, `PATCH /platform/tenants/:id/status` |
| menu | `GET /tenants/:slug/menu/categories`, `GET /tenants/:slug/menu/products`, `GET /tenants/:slug/menu/products/:slug`, `GET /tenants/:slug/menu/modifiers`, `PATCH /menu/products/:id/stop-list` |
| orders | `GET/POST /tenants/:slug/orders`, `GET /tenants/:slug/orders/:id`, `PATCH /tenants/:slug/orders/:id/status` |
| queue | `GET /tenants/:slug/queue`, `PATCH /tenants/:slug/queue/:id/status` |
| delivery | `GET /tenants/:slug/delivery/couriers`, `GET /tenants/:slug/delivery/assignments`, `POST /tenants/:slug/delivery/assignments`, `PATCH /tenants/:slug/delivery/assignments/:id` |
| payments | `GET /tenants/:slug/payments/methods`, `GET /tenants/:slug/payments`, `POST /tenants/:slug/payments/intent` (placeholder) |
| ads | `GET /ads/campaigns?scope&tenantSlug&slot&status`, `POST /ads/:id/impression`, `POST /ads/:id/click` |
| notifications | `GET /tenants/:slug/notifications`, `POST /tenants/:slug/notifications/:id/read` |
| analytics | `GET /tenants/:slug/analytics/dashboard`, `.../revenue`, `.../top-products`, `GET /analytics/ad-funnel`, `GET /platform/analytics/dashboard` |
| platform | `GET /platform/tenants`, `GET /platform/tenants/:id`, `PATCH .../status`, `GET /platform/subscriptions`, `PATCH /platform/tenants/:slug/plan`, `GET /platform/audit-logs` |

## Что нужно от backend в первую очередь

1. Auth (login/register/refresh) + RBAC-роли (`client`, `tenant_owner`,
   `tenant_manager`, `platform_admin`).
2. Tenant resolution по subdomain/`?tenant=` + заголовок `X-Tenant-Slug`.
3. Menu CRUD + stop-list.
4. Orders + kitchen queue + delivery assignments.
5. Ads tracking (impression/click) — сейчас считаются в mock-репозитории.

## TODO — требования к backend

1. **GET /tenants/:slug/orders/my** — список заказов клиента (свои заказы
   авторизованного клиента и/или по гостевому токену). Сейчас GET /orders —
   staff-only, поэтому «Мои заказы» в real-режиме рендерятся из локального
   реестра sp_my_orders:<tenantSlug> (см. pp/services/orders/my-orders-registry.ts),
   статус подтягивается через GET /orders/:id. После появления эндпоинта —
   заменить реестр на серверный список.
2. **Idempotency-Key** на POST /orders — защита от двойного списания при
   ретраях (сейчас frontend генерирует ключ, backend должен уважать его).
3. **refresh-token rotation + httpOnly cookie** (BFF) — см. docs/security.md.
4. **Гостевой трекинг** — уже есть: GET /orders/:id?token=<customerAccessToken>; токен сохраняется в localStorage sp_order_token_<id> при создании заказа и принимается из URL ?token= на странице заказа.
