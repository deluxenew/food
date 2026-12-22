/**
 * P3-1: редирект после входа персонала по роли.
 *
 * Форма персонала используется на двух страницах (/admin/login и
 * /platform/login) с разными redirectOnSuccess. Без проверки роли
 * platform_admin, вошедший через /admin/login, попадает в /admin и
 * получает 403; персонал тенанта, вошедший через /platform/login, — так же
 * 403 в платформенной зоне. Ролевой редирект снимает обе проблемы.
 */

import type { UserRole } from '../types/domains/auth';

/** Целевая страница platform-зоны по умолчанию. */
export const PLATFORM_HOME = '/platform/tenants';
/** Целевая страница tenant-зоны по умолчанию. */
export const ADMIN_HOME = '/admin';

/**
 * S16: ?redirect= — только Внутренние пути: начинается с "/" и второй
 * символ НЕ "/" (протокол-относительный //evil.com запрещён). Всё остальное
 * (внешний URL, //, пустая строка, не-строка) → fallback. "/\evil.com"
 * проходит regex, но остаётся внутри SPA (router.push, same-origin) —
 * полной навигации не происходит.
 */
export function safeRedirectTarget(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && /^\/(?!\/)/.test(raw) ? raw : fallback;
}

/**
 * Корректирует цель редиректа под роль вошедшего:
 * - platform_admin → только /platform/* (иначе /platform/tenants);
 * - персонал тенанта → не /platform/* (иначе /admin);
 * - прочие роли (client) — цель без изменений.
 */
export function resolveStaffLoginTarget(role: UserRole | null, target: string): string {
  if (role === 'platform_admin') {
    return target.startsWith('/platform') ? target : PLATFORM_HOME;
  }
  if (role === 'tenant_owner' || role === 'tenant_manager') {
    return target.startsWith('/platform') ? ADMIN_HOME : target;
  }
  // R1.1b: курьер после входа всегда в своём кабинете.
  if (role === 'courier') {
    return target.startsWith('/courier') ? target : '/courier';
  }
  return target;
}