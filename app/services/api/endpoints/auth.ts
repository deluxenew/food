/** Auth API: mock или real в зависимости от NUXT_PUBLIC_ENABLE_MOCKS. */

import { apiFetch } from '../http';
import { buildSession, mapAuthUser, slugifyName } from '../mappers';
import type { BackendAuthUser, BackendTokenPayload } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { authRepository } from '../../mock/repositories/authRepository';
import type { AuthSession, AuthUser, CustomerRegisterRequest, LoginRequest, RegisterRequest } from '../../../types/domains/auth';

export const authApi = {
  async login(input: LoginRequest): Promise<AuthSession> {
    if (isMockMode()) return authRepository.login(input);
    const payload = await apiFetch<BackendTokenPayload>('/auth/login', {
      method: 'POST',
      body: { email: input.email, password: input.password },
    });
    return buildSession(payload);
  },

  async register(input: RegisterRequest): Promise<AuthSession> {
    if (isMockMode()) return authRepository.register(input);
    // Backend ждёт вложенный tenant:{slug,name}; slug — заданный или транслит имени.
    const slug = input.tenantSlug || slugifyName(input.name);
    const payload = await apiFetch<BackendTokenPayload>('/auth/register', {
      method: 'POST',
      body: {
        email: input.email,
        password: input.password,
        name: input.name,
        tenant: { slug, name: input.name },
      },
    });
    // tenantSlug приписываем к пользователю сессии — редирект на /admin?tenant=slug.
    return buildSession(payload, slug);
  },

  /**
   * Вход/регистрация обычного пользователя витрины (телефон + имя, без пароля).
   * Backend customer-entry идемпотентен по телефону: новый номер — создаёт,
   * существующий — выдаёт токены (вход).
   */
  async registerCustomer(input: CustomerRegisterRequest, tenantSlug: string): Promise<AuthSession> {
    if (isMockMode()) return authRepository.registerCustomer(input, tenantSlug);
    const payload = await apiFetch<BackendTokenPayload>('/auth/customer-entry', {
      method: 'POST',
      query: { tenant: tenantSlug },
      body: { name: input.name, phone: input.phone, ...(input.email ? { email: input.email } : {}) },
    });
    return buildSession(payload);
  },

  async logout(refreshToken?: string): Promise<void> {
    if (isMockMode()) return authRepository.logout();
    // Backend требует refresh-токен (мин. 32 символа); без него — тихий no-op.
    if (!refreshToken || refreshToken.length < 32) return;
    await apiFetch('/auth/logout', { method: 'POST', body: { refreshToken } });
  },

  async me(): Promise<AuthUser> {
    if (isMockMode()) return authRepository.me();
    const payload = await apiFetch<{ user: BackendAuthUser; plan: string | null }>('/auth/me');
    return mapAuthUser(payload.user);
  },
};