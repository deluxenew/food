import { describe, expect, it, vi } from 'vitest';
import { authRepository } from '../../../app/services/mock/repositories/authRepository';

// N9-4: me() должен читать сессию из cookie, а не возвращать вечного demo-owner.
const { readSessionCookieSpy } = vi.hoisted(() => ({ readSessionCookieSpy: vi.fn() }));
vi.mock('../../../app/services/api/cookies', () => ({
  readSessionCookie: readSessionCookieSpy,
}));

describe('mock authRepository.me (N9-4): сессия из cookie, без сессии — 401', () => {
  it('нет сессии → ошибка 401', async () => {
    readSessionCookieSpy.mockReturnValue(null);
    await expect(authRepository.me()).rejects.toThrow('UNAUTHORIZED');
  });

  it('есть сессия → возвращает её user', async () => {
    const user = {
      id: 'usr-1',
      name: 'Owner',
      email: 'owner@example.local',
      phone: null,
      role: 'tenant_owner' as const,
      tenantSlug: 'demo-shaurma',
      hasPassword: true,
      avatarUrl: null,
      createdAt: new Date().toISOString(),
    };
    readSessionCookieSpy.mockReturnValue({
      accessToken: '',
      refreshToken: 'mock-refresh-1',
      user,
      expiresAt: '',
    });
    const result = await authRepository.me();
    expect(result.id).toBe('usr-1');
    expect(result.email).toBe('owner@example.local');
  });
});