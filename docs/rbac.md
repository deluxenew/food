# RBAC

## Роли

| Роль | Зона | Назначение |
|---|---|---|
| `client` | витрина | просмотр меню, корзина, оформление заказов |
| `tenant_owner` | /admin | полный контроль тенанта (меню, заказы, настройки) |
| `tenant_manager` | /admin | операционка без настроек тенанта |
| `platform_admin` | /platform | SaaS-владелец: тенанты, биллинг, аудит |
| `courier` | /courier | курьерский кабинет: свои доставки + свободные, заработок (R1.1b) |

## Матрица прав

`app/utils/permissions.ts` — `ROLE_PERMISSIONS: Record<UserRole, Permission[]>`.
Права строковые (`menu:manage`, `orders:read`, `queue:manage`, `platform:tenants`, …).

Функции: `hasPermission(role, permission)`, `hasAnyPermission`, `roleAllowed(role, requiredRoles)`.

## Middleware

1. `auth.global.ts` — защищает `/admin`, `/platform` и `/courier` (кроме login-страниц);
   нет сессии → редирект на login зоны с `?redirect=`.
2. `rbac.ts` — именной middleware для страниц: `definePageMeta({ rbac: [...] })`;
   роль пользователя должна входить в список, иначе 403. Исключение — зона
   `/courier`: аутентифицированный не-курьер редиректится на `/courier/login`.
3. `tenant.global.ts` — резолвит тенант до входа в зону.

## Компонент

`components/domain/auth/RoleGuard.vue` — рендерит слот только если роль
пользователя подходит (`<RoleGuard :roles="['platform_admin']">`).

## Mock-правило входа

`app/services/mock/repositories/authRepository.ts` (префикс email):
`admin@…` → `platform_admin`; `manager@…` → `tenant_manager` (операционка,
настройки read-only); `courier@…` → `courier` (кабинет курьера, R1.1b);
любой другой email → `tenant_owner` (привязан к
`demo-shaurma`). Пароль любой от 8 символов (S16: формы требуют минимум 8).
Демо-учётки — в README.md.