# Tenant resolution

Мультитенантность: один frontend обслуживает много точек общепита.

## Порядок резолва slug

1. **Subdomain** — `demo-shaurma.shawarma.example.com` → `demo-shaurma`.
   Зарезервированные поддомены (`www`, `app`, `admin`, `platform`, `api`,
   `static`, `cdn`, `mail`) и `localhost`/IP игнорируются.
2. **Query** — `/?tenant=costroma-grill`.
3. **Env** — `NUXT_PUBLIC_DEFAULT_TENANT_SLUG` (fallback для разработки).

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