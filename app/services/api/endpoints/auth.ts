/** Auth API: mock или real в зависимости от NUXT_PUBLIC_ENABLE_MOCKS. */

import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { authRepository } from '../../mock/repositories/authRepository';
import type { AuthSession, AuthUser, LoginRequest, RegisterRequest } from '../../../types/domains/auth';

export const authApi = {
  async login(input: LoginRequest): Promise<AuthSession> {
    if (isMockMode()) return authRepository.login(input);
    return apiFetch<AuthSession>('/auth/login', { method: 'POST', body: { ...input } });
  },

  async register(input: RegisterRequest): Promise<AuthSession> {
    if (isMockMode()) return authRepository.register(input);
    return apiFetch<AuthSession>('/auth/register', { method: 'POST', body: { ...input } });
  },

  async logout(): Promise<void> {
    if (isMockMode()) return authRepository.logout();
    await apiFetch('/auth/logout', { method: 'POST' });
  },

  async me(): Promise<AuthUser> {
    if (isMockMode()) return authRepository.me();
    return apiFetch<AuthUser>('/auth/me');
  },
};