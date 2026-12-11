/** Store аутентификации: сессия в cookie + состояние. */

import { defineStore } from 'pinia';
import { authApi } from '../services/api/endpoints/auth';
import { SESSION_COOKIE } from '../services/api/http';
import type { AuthSession, AuthUser, LoginRequest, RegisterRequest, UserRole } from '../types/domains/auth';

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
      const raw = useCookie<AuthSession | null>(SESSION_COOKIE, {
        default: () => null,
        maxAge: 60 * 60 * 24 * 7,
        sameSite: 'lax',
      }).value;
      this.session = raw;
      this.hydrated = true;
    },

    persist(session: AuthSession | null): void {
      this.session = session;
      useCookie<AuthSession | null>(SESSION_COOKIE, {
        default: () => null,
        maxAge: session ? 60 * 60 * 24 * 7 : 0,
        sameSite: 'lax',
      }).value = session;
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

    async logout(): Promise<void> {
      try {
        await authApi.logout();
      } finally {
        this.persist(null);
        this.hydrated = true;
      }
    },
  },
});