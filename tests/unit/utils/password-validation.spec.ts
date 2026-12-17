import { describe, expect, it } from 'vitest';
import { mapPasswordError, validatePasswordForm } from '../../../app/utils/password-validation';

/** O2: клиентская валидация пароля и маппинг ApiError (401/422) в форму. */

describe('validatePasswordForm (O2)', () => {
  it('парольный: currentPassword обязателен, новый 8–200', () => {
    expect(validatePasswordForm({ currentPassword: '', newPassword: 'NewSecret123!' }, { hasPassword: true })).toEqual({
      currentPassword: 'Укажите текущий пароль',
    });
    expect(validatePasswordForm({ currentPassword: 'old', newPassword: 'short' }, { hasPassword: true })).toEqual({
      newPassword: 'Пароль — от 8 до 200 символов',
    });
    expect(validatePasswordForm({ currentPassword: 'old', newPassword: 'NewSecret123!' }, { hasPassword: true })).toEqual({});
  });

  it('гость: currentPassword не требуется, новый 8–200', () => {
    expect(validatePasswordForm({ currentPassword: '', newPassword: 'NewSecret123!' }, { hasPassword: false })).toEqual({});
    expect(validatePasswordForm({ currentPassword: '', newPassword: 'x'.repeat(201) }, { hasPassword: false })).toEqual({
      newPassword: 'Пароль — от 8 до 200 символов',
    });
  });
});

describe('mapPasswordError (O2)', () => {
  function apiError(code: string, message: string, status?: number, details?: unknown): Error {
    return Object.assign(new Error(message), { code, status, details });
  }

  it('401 → ошибка под текущим паролем', () => {
    expect(mapPasswordError(apiError('UNAUTHORIZED', 'Неверный текущий пароль', 401))).toEqual({
      fieldErrors: { currentPassword: 'Неверный текущий пароль' },
      formError: null,
    });
  });

  it('422 с zod-issues → ошибки под полями', () => {
    const error = apiError('VALIDATION_ERROR', 'Валидация', 422, {
      issues: [{ path: 'newPassword', message: 'Пароль минимум 8 символов' }],
    });
    expect(mapPasswordError(error)).toEqual({
      fieldErrors: { newPassword: 'Пароль минимум 8 символов' },
      formError: null,
    });
  });

  it('422 бизнес-правила (не тот тип аккаунта) → общий formError', () => {
    const error = apiError('VALIDATION_ERROR', 'У аккаунта уже есть пароль — используйте /auth/password-change', 422);
    expect(mapPasswordError(error)).toEqual({
      fieldErrors: {},
      formError: 'У аккаунта уже есть пароль — используйте /auth/password-change',
    });
  });

  it('422 mock про длину → под новым паролем; сеть → общий formError', () => {
    expect(mapPasswordError(apiError('VALIDATION_ERROR', 'Пароль минимум 8 символов', 422))).toEqual({
      fieldErrors: { newPassword: 'Пароль минимум 8 символов' },
      formError: null,
    });
    expect(mapPasswordError(apiError('UNKNOWN_ERROR', 'Сеть недоступна'))).toEqual({
      fieldErrors: {},
      formError: 'Сеть недоступна',
    });
  });
});
