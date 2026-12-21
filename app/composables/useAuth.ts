/** Auth-обёртка над store. */

import { useAuthStore } from '../stores/auth';
import type { CustomerRegisterRequest, LoginRequest, RegisterRequest, UserRole } from '../types/domains/auth';

export function useAuth() {
  const store = useAuthStore();

  return {
    store,
    user: computed(() => store.user),
    role: computed(() => store.role as UserRole | null),
    isAuthenticated: computed(() => store.isAuthenticated),
    isTenantStaff: computed(() => store.isTenantStaff),
    isPlatformAdmin: computed(() => store.isPlatformAdmin),
    isCourier: computed(() => store.isCourier),
    hydrate: () => store.hydrate(),
    login: (input: LoginRequest) => store.login(input),
    register: (input: RegisterRequest) => store.register(input),
    registerCustomer: (input: CustomerRegisterRequest, tenantSlug: string) => store.registerCustomer(input, tenantSlug),
    logout: () => store.logout(),
  };
}