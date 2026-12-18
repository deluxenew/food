/** Store аутентификации: сессия в cookie + состояние. */

import { defineStore } from 'pinia';
import { authApi } from '../services/api/endpoints/auth';
import { readSessionCookie, writeSessionCookie } from '../services/api/cookies';
import type { AuthSession, AuthUser, CustomerRegisterRequest, LoginRequest, ProfileUpdateRequest, RegisterRequest, UserRole } from '../types/domains/auth';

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
    isCourier: (state): boolean => state.session?.user.role === 'courier',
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

    /**
     * Редактирование профиля (backend PATCH /auth/me, B1/B3): обновлённый user
     * мерджится в текущую сессию, токены и expiresAt НЕ меняются (backend не
     * перевыпускает токены при правке профиля). Ошибки пробрасываются как есть
     * — ApiError-форма конверта: code/status/details (401-гейт пароля,
     * 409 CONFLICT с details.field, 422 пустое тело).
     */
    async updateProfile(input: ProfileUpdateRequest): Promise<AuthUser> {
      const user = await authApi.updateProfile(input);
      // Guard: без сессии мержить нечего (mock/real сами вернут 401 раньше).
      if (this.session) this.persist({ ...this.session, user });
      return user;
    },

    /**
     * Загрузка аватара (backend POST /auth/avatar, O1): обновлённый user
     * мерджится в текущую сессию, токены НЕ меняются. Ошибки пробрасываются
     * как есть (ApiError-форма: 415 FILE_TYPE_INVALID, 413 FILE_TOO_LARGE,
     * 422 VALIDATION_ERROR — файл не передан).
     */
    async uploadAvatar(file: File): Promise<AuthUser> {
      const user = await authApi.uploadAvatar(file);
      if (this.session) this.persist({ ...this.session, user });
      return user;
    },

    /**
     * O2: смена пароля (POST /auth/password-change): обновлённый user мерджится
     * в сессию, затем refreshUser подтягивает свежие данные с /auth/me. Сбой
     * me() после успешной мутации не превращает операцию в ошибку.
     */
    async changePassword(currentPassword: string, newPassword: string): Promise<AuthUser> {
      const { user, accessToken } = await authApi.changePassword(currentPassword, newPassword);
      // F3: свежий accessToken (актуальный emailVerified) сохраняем в сессию.
      if (this.session) this.persist({ ...this.session, user, ...(accessToken ? { accessToken } : {}) });
      try {
        await this.refreshUser();
      } catch {
        // Пароль уже изменён — сетевой сбой при refresh не роняет успех.
      }
      return user;
    },

    /** O2: установка пароля гостем (POST /auth/password-set) — как смена. */
    async setPassword(newPassword: string): Promise<AuthUser> {
      const { user, accessToken } = await authApi.setPassword(newPassword);
      // F3: свежий accessToken с emailVerified=true — без него realtime
      // email-proof работал бы только после refresh-ротации (до 15 мин).
      if (this.session) this.persist({ ...this.session, user, ...(accessToken ? { accessToken } : {}) });
      try {
        await this.refreshUser();
      } catch {
        // Пароль уже установлен — сетевой сбой при refresh не роняет успех.
      }
      return user;
    },

    /**
     * Освежение пользователя по /auth/me: мерджит свежий user в сессию
     * (токены не трогаем). При 401 НЕ разлогинивает молча — http-слой уже
     * обрабатывает 401; ошибка пробрасывается вызывающей стороне.
     */
    async refreshUser(): Promise<AuthUser | null> {
      if (!this.session) return null;
      const user = await authApi.me();
      this.persist({ ...this.session, user });
      return user;
    },
  },
});