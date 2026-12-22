import { describe, expect, it } from 'vitest';
import {
  ADMIN_HOME,
  PLATFORM_HOME,
  resolveStaffLoginTarget,
  safeRedirectTarget,
} from '../../../app/utils/auth-redirect';

/**
 * P3-1: ролевой редирект после входа персонала.
 */
describe('resolveStaffLoginTarget', () => {
  it('platform_admin с целью вне /platform попадает в platform-зону', () => {
    expect(resolveStaffLoginTarget('platform_admin', '/admin')).toBe(PLATFORM_HOME);
    expect(resolveStaffLoginTarget('platform_admin', '/')).toBe(PLATFORM_HOME);
  });

  it('platform_admin сохраняет яльную platform-цель', () => {
    expect(resolveStaffLoginTarget('platform_admin', '/platform/tenants')).toBe('/platform/tenants');
    expect(resolveStaffLoginTarget('platform_admin', '/platform/billing/subscriptions?redirect=x')).toBe(
      '/platform/billing/subscriptions?redirect=x',
    );
  });

  it('персонал тенанта с целью /platform* уходит в tenant-зону', () => {
    expect(resolveStaffLoginTarget('tenant_owner', '/platform/tenants')).toBe(ADMIN_HOME);
    expect(resolveStaffLoginTarget('tenant_manager', '/platform/login')).toBe(ADMIN_HOME);
  });

  it('персонал тенанта сохраняет обычную цель', () => {
    expect(resolveStaffLoginTarget('tenant_owner', '/admin')).toBe('/admin');
    expect(resolveStaffLoginTarget('tenant_manager', '/')).toBe('/');
  });

  it('query.redirect с ?redirect= внутри platform-пути не ломается', () => {
    expect(resolveStaffLoginTarget('tenant_owner', '/platform?x=1')).toBe(ADMIN_HOME);
  });

  it('курьер после входа остаётся в зоне /courier', () => {
    expect(resolveStaffLoginTarget('courier', '/')).toBe('/courier');
    expect(resolveStaffLoginTarget('courier', '/admin')).toBe('/courier');
    expect(resolveStaffLoginTarget('courier', '/courier/delivery/mct-1')).toBe('/courier/delivery/mct-1');
  });

  it('прочая роль (client) — цель без изменений', () => {
    expect(resolveStaffLoginTarget('client', '/client/menu')).toBe('/client/menu');
    expect(resolveStaffLoginTarget(null, '/')).toBe('/');
  });
});

/**
 * S16: ?redirect= — только внутренние пути (open-redirect закрыт).
 */
describe('safeRedirectTarget', () => {
  it('внутренний путь сохраняется', () => {
    expect(safeRedirectTarget('/client/menu', '/')).toBe('/client/menu');
    expect(safeRedirectTarget('/platform?redirect=x', '/')).toBe('/platform?redirect=x');
    expect(safeRedirectTarget('/', '/')).toBe('/');
  });

  it('внешний URL и protocol-relative //evil.com → fallback', () => {
    expect(safeRedirectTarget('https://evil.com', '/')).toBe('/');
    expect(safeRedirectTarget('http://evil.com/x', '/')).toBe('/');
    expect(safeRedirectTarget('//evil.com', '/')).toBe('/');
    expect(safeRedirectTarget('javascript:alert(1)', '/')).toBe('/');
  });

  it('/\\evil.com проходит regex, но остаётся внутри SPA (router.push, same-origin)', () => {
    expect(safeRedirectTarget('/\\evil.com', '/')).toBe('/\\evil.com');
  });

  it('пустая строка и не-строка → fallback', () => {
    expect(safeRedirectTarget('', '/')).toBe('/');
    expect(safeRedirectTarget(undefined, '/')).toBe('/');
    expect(safeRedirectTarget(['//evil.com'], '/')).toBe('/');
    expect(safeRedirectTarget({ href: '//evil.com' }, '/')).toBe('/');
  });
});