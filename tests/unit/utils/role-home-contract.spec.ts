import { describe, expect, it } from 'vitest';
import {
  ROLE_HOME_CONTRACT,
  WEB_ROLE_HOME,
  webHomeForBackendRole,
  type ContractRole,
  type HomeZone,
} from '../../../app/utils/role-home-contract';

/**
 * Межклиентский контракт домов после входа (food-root/AGENTS.md,
 * раздел «Контракт ролевых домов»). Ключ — backend-роль.
 */
describe('ROLE_HOME_CONTRACT — дома после входа по ролям', () => {
  it('ровно 6 backend-ролей, каждая один раз', () => {
    const roles = ROLE_HOME_CONTRACT.map((entry) => entry.role);
    expect([...roles].sort()).toEqual(
      ['CUSTOMER', 'COURIER', 'MANAGER', 'STAFF', 'SUPER_ADMIN', 'TENANT_OWNER'].sort(),
    );
    expect(new Set(roles).size).toBe(6);
  });

  it.each(ROLE_HOME_CONTRACT)(
    '$role → $webPath (каноническая зона $zone)',
    ({ role, zone, webPath }) => {
      expect(WEB_ROLE_HOME[role]).toBe(webPath);
      expect(webHomeForBackendRole(role)).toBe(webPath);
      expect(zone satisfies HomeZone).toBeTruthy();
    },
  );

  it('SUPER_ADMIN → платформа (/platform/tenants)', () => {
    expect(WEB_ROLE_HOME.SUPER_ADMIN).toBe('/platform/tenants');
  });

  it('TENANT_OWNER и MANAGER → управление точкой /admin (витрина + настройки)', () => {
    expect(WEB_ROLE_HOME.TENANT_OWNER).toBe('/admin');
    expect(WEB_ROLE_HOME.MANAGER).toBe('/admin');
  });

  it('STAFF → заказы точки /admin/orders (не дашборд /admin)', () => {
    expect(WEB_ROLE_HOME.STAFF).toBe('/admin/orders');
  });

  it('COURIER → кабинет /courier', () => {
    expect(WEB_ROLE_HOME.COURIER).toBe('/courier');
  });

  it('CUSTOMER → витрина /client/menu', () => {
    expect(WEB_ROLE_HOME.CUSTOMER).toBe('/client/menu');
  });

  it('webHomeForBackendRole: null/неизвестная роль → null', () => {
    expect(webHomeForBackendRole(null)).toBeNull();
    expect(webHomeForBackendRole(undefined)).toBeNull();
    expect(webHomeForBackendRole('HACKER')).toBeNull();
  });

  it('типы ролей контракта совпадают с backend-именами', () => {
    const expected: ContractRole[] = [
      'SUPER_ADMIN',
      'TENANT_OWNER',
      'MANAGER',
      'STAFF',
      'COURIER',
      'CUSTOMER',
    ];
    expect(ROLE_HOME_CONTRACT.map((entry) => entry.role)).toEqual(expected);
  });
});
