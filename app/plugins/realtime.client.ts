/**
 * Realtime-плагин (только client): автоподключение сокетов по роли сессии.
 *
 *  - platform_admin            → /platform;
 *  - tenant_owner/manager      → /staff (текущий тенант: store → cookie → user);
 *  - client (клиент витрины)   → автоподключения нет: страницы заказов
 *    (/client) подключаются сами по orderId;
 *  - аноним                    → ничего.
 *
 * Реакции: смена роли (логин/логаут) и смена тенанта пересоздают соединения.
 * Mock-режим — realtime выключен полностью.
 */

import { useAuthStore } from '../stores/auth';
import { useRealtimeStore } from '../stores/realtime';
import { useTenantStore } from '../stores/tenant';
import { readTenantCookie } from '../services/api/cookies';
import { isMockMode } from '../services/mock/mockMode';

export default defineNuxtPlugin(() => {
  if (!import.meta.client || isMockMode()) return;

  const auth = useAuthStore();
  const tenant = useTenantStore();
  const realtime = useRealtimeStore();

  /** Текущий тенант: store → cookie → привязка пользователя → default из конфига. */
  function resolveTenantSlug(): string | null {
    const config = useRuntimeConfig();
    return tenant.slug ?? readTenantCookie() ?? auth.user?.tenantSlug ?? (config.public.defaultTenantSlug || null);
  }

  function isStaffRole(): boolean {
    // R1.1b: курьер тоже на /staff (backend STAFF_ROLES включает COURIER).
    return auth.role === 'tenant_owner' || auth.role === 'tenant_manager' || auth.role === 'courier';
  }

  /** Синхронизирует соединения с текущей ролью/тенантом. */
  function sync(): void {
    auth.hydrate();
    const role = auth.role;

    if (!role) {
      // Аноним/логаут — все соединения закрыть.
      realtime.disconnectAll();
      return;
    }
    if (role === 'platform_admin') {
      realtime.connectPlatform();
      realtime.disconnect('staff');
      return;
    }
    if (isStaffRole()) {
      const slug = resolveTenantSlug();
      if (slug) realtime.connectStaff(slug);
      realtime.disconnect('platform');
      return;
    }
    // Роль client: /client подключают страницы заказов сами.
    realtime.disconnect('staff');
    realtime.disconnect('platform');
  }

  sync();

  // Смена роли (логин/логаут/смена сессии) — пересинхронизация.
  // flush: 'post' обязателен: useCookie пишет document.cookie отложенно
  // (внутренний watcher в pre-фазе флаша), а watch на auth.role без flush
  // отработал бы в той же pre-фазе РАНЬШЕ записи cookie (job id меньше) —
  // при логине connectStaff получил бы REALTIME_NO_AUTH, сессия ещё не в cookie.
  watch(() => auth.role, sync, { flush: 'post' });
  // Смена тенанта — reconnect /staff с новым slug (курсор сбросится в сторе).
  watch(resolveTenantSlug, (slug) => {
    if (slug && isStaffRole()) realtime.connectStaff(slug);
  });
});