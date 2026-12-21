/** F-SA4: платформенные пользователи — список с фильтрами и мутации. */

import { usePlatformStore } from '../../../stores/domain/platform';
import type {
  CreateOwnerRequest,
  CreateOwnerResult,
  PlatformAssignableRole,
  PlatformStaffInviteRequest,
  PlatformStaffInviteResult,
  PlatformUser,
  PlatformUserQuery,
} from '../../../types/domains/platform';

export function usePlatformUsers() {
  const store = usePlatformStore();

  async function load(query: PlatformUserQuery): Promise<PlatformUser[]> {
    await store.loadUsers(query);
    return store.users;
  }

  /** Смена роли; null — ошибка (store.error). */
  async function changeRole(id: string, role: PlatformAssignableRole): Promise<PlatformUser | null> {
    return store.changeUserRole(id, role);
  }

  /** Де-/реактивация; null — ошибка (store.error). */
  async function setStatus(id: string, isActive: boolean): Promise<PlatformUser | null> {
    return store.setUserStatus(id, isActive);
  }

  /** Создание владельца тенанта; null — ошибка (store.error). */
  async function createOwner(tenantId: string, request: CreateOwnerRequest): Promise<CreateOwnerResult | null> {
    return store.createOwner(tenantId, request);
  }

  /** Кросс-тенантный инвайт персонала; null — ошибка (store.error). */
  async function inviteStaff(request: PlatformStaffInviteRequest): Promise<PlatformStaffInviteResult | null> {
    return store.inviteStaff(request);
  }

  return {
    users: computed(() => store.users),
    loading: computed(() => store.loading),
    error: computed(() => store.error),
    load,
    changeRole,
    setStatus,
    createOwner,
    inviteStaff,
  };
}