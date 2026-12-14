# Tenant resolution

Мультитенантность: один frontend обслуживает много точек общепита.

## Порядок резолва slug

1. **Subdomain** — `demo-shaurma.shawarma.example.com` → `demo-shaurma`.
   Зарезервированные поддомены (`www`, `app`, `admin`, `platform`, `api`,
   `static`, `cdn`, `mail`) и `localhost`/IP игнорируются.
2. **Query** — `/?tenant=costroma-grill`.
3. **Cookie** — `sp_tenant_slug` (N5): последний выбранный тенант живёт между
   переходами, `?tenant=` не нужно тащить в каждую ссылку. Cookie пишется при
   каждой загрузке тенанта (`tenantStore.loadBySlug` → `writeTenantCookie`).
4. **Сессия** — тенант аутентифицированного пользователя.
5. **Env** — `NUXT_PUBLIC_DEFAULT_TENANT_SLUG` (fallback для разработки).

Порядок по зонам: **client** — query > cookie > сессия; **admin** — сессия >
query > cookie (персонал не может переопределить свой тенант query-параметром).
Каждый кандидат валидируется (`isValidTenantSlug`), невалидный отбрасывается.

Если slug не найден → редирект на `/tenant-required` (выбор точки).

Логика: `app/utils/tenant.ts` (чистые функции, покрыты тестами),
middleware `app/middleware/tenant.global.ts`.

## Propagation контекста

- Tenant-контекст фиксируется в store и cookie `sp_tenant_slug`.
- `http.ts` подставляет заголовок `X-Tenant-Slug` во все real API-запросы.
- Branding тенанта (цвета, тема) применяется `TenantBrandingProvider`
  к CSS-переменным `--tenant-primary` / `--tenant-accent`.
- Платформенная зона (`/platform`) и `/tenant-required` тенант не требуют.

## Dev-режим

```bash
# все запросы идут в demo-shaurma
NUXT_PUBLIC_DEFAULT_TENANT_SLUG=demo-shaurma npm run dev

# конкретный тенант через query
http://localhost:3000/?tenant=costroma-grill
```

В mock-режиме в хедере витрины появляется быстрый переключатель тенантов
(`TenantQuickSwitch`, `data-testid="tenant-switch"`) — только dev-возможность,
в real-режиме компонент не рендерится. Переключение живое: store + cookie
обновляются, reactive-ключи `useAsyncData` перезагружают данные.