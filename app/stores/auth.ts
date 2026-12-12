/** Store аутентификации: сессия в cookie + состояние. */

import { defineStore } from 'pinia';
import { authApi } from '../services/api/endpoints/auth';
import { readSessionCookie, writeSessionCookie } from '../services/api/cookies';
import type { AuthSession, AuthUser, CustomerRegisterRequest, LoginRequest, RegisterRequest, UserRole } from '../types/domains/auth';

interface AuthState {
  session: AuthSession | null;
  hydrated: boolean;
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    session: null,
    hydrated: false,
  }),

  getters: {
    user: (state): AuthUser | null => state.session?.user ?? null,
    role: (state): UserRole | null => state.session?.user.role ?? null,
    isAuthenticated: (state): boolean => state.session !== null,
    isTenantStaff: (state): boolean =>
      state.session?.user.role === 'tenant_owner' || state.session?.user.role === 'tenant_manager',
    isPlatformAdmin: (state): boolean => state.session?.user.role === 'platform_admin',
  },

  actions: {
    /** Читает сессию из cookie (SSR + client). Вызывается middleware'ами. */
    hydrate(): void {
      if (this.hydrated) return;
      this.session = readSessionCookie();
      this.hydrated = true;
    },

    persist(session: AuthSession | null): void {
      this.session = session;
      writeSessionCookie(session);
    },

    async login(input: LoginRequest): Promise<AuthSession> {
      const session = await authApi.login(input);
      this.persist(session);
      return session;
    },

    async register(input: RegisterRequest): Promise<AuthSession> {
      const session = await authApi.register(input);
      this.persist(session);
      return session;
    },

    /** Вход/регистрация клиента витрины (телефон + имя, без пароля). */
    async registerCustomer(input: CustomerRegisterRequest, tenantSlug: string): Promise<AuthSession> {
      const session = await authApi.registerCustomer(input, tenantSlug);
      this.persist(session);
      return session;
    },

    async logout(): Promise<void> {
      // backend logout гасит refresh-family: передаём текущий refresh-токен.
      const refreshToken = this.session?.refreshToken;
      try {
        await authApi.logout(refreshToken);
      } finally {
        this.persist(null);
        this.hydrated = true;
      }
    },
  },
});