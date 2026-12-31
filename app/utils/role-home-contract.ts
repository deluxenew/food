/**
 * Единый межклиентский контракт домов после входа.
 *
 * Ключ — backend-роль (те же строки, что в Flutter `UserRole.apiValue`
 * и в enum `user_role` food-backend). Во web STAFF маппится в
 * `tenant_manager` (отдельной web-роли нет, см. services/api/mappers.ts),
 * но дом контракта для STAFF — экран заказов точки `/admin/orders`.
 *
 * Канонические зоны и Flutter-маршруты зафиксированы в
 * food-root/AGENTS.md (репозиторий deluxenew/food-root, раздел
 * «Контракт ролевых домов»); Flutter-зеркало —
 * app/lib/src/router/smart_home.dart (`roleHomeRoute`).
 */

export type ContractRole =
  | 'SUPER_ADMIN'
  | 'TENANT_OWNER'
  | 'MANAGER'
  | 'STAFF'
  | 'COURIER'
  | 'CUSTOMER';

export type HomeZone =
  | 'platform'
  | 'tenant_storefront_settings'
  | 'tenant_orders'
  | 'courier'
  | 'storefront';

export interface RoleHomeContractEntry {
  role: ContractRole;
  /** Каноническая зона продукта (не зависит от клиента). */
  zone: HomeZone;
  /** Конкретный маршрут Nuxt-клиента после входа. */
  webPath: string;
}

export const ROLE_HOME_CONTRACT: readonly RoleHomeContractEntry[] = [
  // Платформа: корень /platform редиректит на /platform/tenants (pages/platform/index.vue).
  { role: 'SUPER_ADMIN', zone: 'platform', webPath: '/platform/tenants' },
  // Владелец/менеджер: витрина точки + управление (настройки/меню/заказы) в /admin.
  { role: 'TENANT_OWNER', zone: 'tenant_storefront_settings', webPath: '/admin' },
  { role: 'MANAGER', zone: 'tenant_storefront_settings', webPath: '/admin' },
  // STAFF: основной экран — заказы точки (во web это /admin/orders).
  { role: 'STAFF', zone: 'tenant_orders', webPath: '/admin/orders' },
  { role: 'COURIER', zone: 'courier', webPath: '/courier' },
  // Покупатель: витрина (меню точки).
  { role: 'CUSTOMER', zone: 'storefront', webPath: '/client/menu' },
];

export const WEB_ROLE_HOME: Readonly<Record<ContractRole, string>> =
  Object.fromEntries(
    ROLE_HOME_CONTRACT.map((entry) => [entry.role, entry.webPath]),
  ) as Record<ContractRole, string>;

/** Дом web-клиента по backend-роли; неизвестная роль → null. */
export function webHomeForBackendRole(role: string | null | undefined): string | null {
  if (!role) return null;
  return WEB_ROLE_HOME[role as ContractRole] ?? null;
}
