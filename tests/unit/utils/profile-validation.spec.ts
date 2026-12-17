import { describe, expect, it } from 'vitest';
import {
  mapProfileUpdateError,
  normalizePhoneInput,
  validateProfileForm,
  type ProfileFormValues,
} from '../../../app/utils/profile-validation';

/**
 * B5: клиентская валидация формы профиля — зеркало zod backend
 * (profileUpdateSchema): name 1..200, email формат ≤200, phone ^\+?[0-9]{10,15}$.
 * Плюс маппинг ошибок updateProfile (409/401/422/прочее) в состояние формы.
 */

function values(overrides: Partial<ProfileFormValues> = {}): ProfileFormValues {
  return { name: 'Иван', email: 'ivan@example.com', phone: '+79001234567', currentPassword: '', ...overrides };
}

const NO_GATE = { hasPassword: false, credentialsChanged: false };

describe('normalizePhoneInput', () => {
  it('убирает пробелы/скобки/дефисы, сохраняет «+»', () => {
    expect(normalizePhoneInput('+7 (900) 123-45-68')).toBe('+79001234568');
    expect(normalizePhoneInput(' 89001234567 ')).toBe('89001234567');
  });
});

describe('validateProfileForm', () => {
  it('корректная форма — без ошибок', () => {
    expect(validateProfileForm(values(), NO_GATE)).toEqual({});
  });

  it('name: пусто и >200 — ошибка; 200 — ок; пробелы trim', () => {
    expect(validateProfileForm(values({ name: '' }), NO_GATE).name).toBeDefined();
    expect(validateProfileForm(values({ name: '   ' }), NO_GATE).name).toBeDefined();
    expect(validateProfileForm(values({ name: 'a'.repeat(201) }), NO_GATE).name).toBeDefined();
    expect(validateProfileForm(values({ name: 'a'.repeat(200) }), NO_GATE).name).toBeUndefined();
    expect(validateProfileForm(values({ name: '  Иван  ' }), NO_GATE).name).toBeUndefined();
  });

  it('email: формат и ≤200; пустой email = «не менять» (без ошибки)', () => {
    expect(validateProfileForm(values({ email: 'no-at' }), NO_GATE).email).toBeDefined();
    expect(validateProfileForm(values({ email: 'a@b' }), NO_GATE).email).toBeDefined();
    expect(validateProfileForm(values({ email: `${'a'.repeat(200)}@x.ru` }), NO_GATE).email).toBeDefined();
    expect(validateProfileForm(values({ email: '' }), NO_GATE).email).toBeUndefined();
    expect(validateProfileForm(values({ email: 'ivan@example.com' }), NO_GATE).email).toBeUndefined();
  });

  it('phone: regex ^\\+?[0-9]{10,15}$ после нормализации; пустой = «не менять»', () => {
    expect(validateProfileForm(values({ phone: '+7 (900) 123-45-68' }), NO_GATE).phone).toBeUndefined();
    expect(validateProfileForm(values({ phone: '+790012345' }), NO_GATE).phone).toBeDefined(); // 9 цифр
    expect(validateProfileForm(values({ phone: '+7900123456789012' }), NO_GATE).phone).toBeDefined(); // 16 цифр
    expect(validateProfileForm(values({ phone: '89001234567abc' }), NO_GATE).phone).toBeDefined();
    expect(validateProfileForm(values({ phone: '' }), NO_GATE).phone).toBeUndefined();
  });

  it('гейт пароля: аккаунт С паролем + изменены email/phone — currentPassword обязателен', () => {
    const gate = { hasPassword: true, credentialsChanged: true };
    expect(validateProfileForm(values({ currentPassword: '' }), gate).currentPassword).toBeDefined();
    expect(validateProfileForm(values({ currentPassword: 'secret' }), gate).currentPassword).toBeUndefined();
  });

  it('гейт не мешает: смена только name или гость без пароля', () => {
    expect(validateProfileForm(values(), { hasPassword: true, credentialsChanged: false }).currentPassword).toBeUndefined();
    expect(validateProfileForm(values(), { hasPassword: false, credentialsChanged: true }).currentPassword).toBeUndefined();
  });
});

describe('mapProfileUpdateError', () => {
  it('409 details.field=email → inline «Email уже занят»', () => {
    const mapped = mapProfileUpdateError({ code: 'CONFLICT', message: 'Email уже используется', status: 409, details: { field: 'email' } });
    expect(mapped).toEqual({ fieldErrors: { email: 'Email уже занят' }, formError: null });
  });

  it('409 details.field=phone → inline «Телефон уже занят»', () => {
    const mapped = mapProfileUpdateError({ status: 409, details: { field: 'phone' }, message: 'Телефон уже используется' });
    expect(mapped.fieldErrors.phone).toBe('Телефон уже занят');
    expect(mapped.formError).toBeNull();
  });

  it('409 без field → общий блок', () => {
    const mapped = mapProfileUpdateError({ status: 409, message: 'Данные заняты' });
    expect(mapped.fieldErrors).toEqual({});
    expect(mapped.formError).toBe('Данные заняты');
  });

  it('401 (гейт) → ошибка под currentPassword', () => {
    const mapped = mapProfileUpdateError({ code: 'UNAUTHORIZED', message: 'Требуется текущий пароль', status: 401 });
    expect(mapped.fieldErrors.currentPassword).toBe('Требуется текущий пароль');
    expect(mapped.formError).toBeNull();
  });

  it('422 details.issues → подсветка полей по path', () => {
    const mapped = mapProfileUpdateError({
      code: 'VALIDATION_ERROR',
      message: 'Ошибка валидации входных данных',
      status: 422,
      details: {
        issues: [
          { path: 'email', message: 'Invalid email' },
          { path: 'phone', message: 'Invalid phone' },
        ],
      },
    });
    expect(mapped.fieldErrors.email).toBe('Invalid email');
    expect(mapped.fieldErrors.phone).toBe('Invalid phone');
  });

  it('422 refine без path («Нечего обновлять») → общий блок', () => {
    const mapped = mapProfileUpdateError({ status: 422, details: { issues: [{ path: '', message: 'Нечего обновлять' }] } });
    expect(mapped.fieldErrors).toEqual({});
    expect(mapped.formError).toBe('Нечего обновлять');
  });

  it('сетевая/прочая ошибка → общий блок с message или fallback', () => {
    expect(mapProfileUpdateError(new Error('Сеть упала')).formError).toBe('Сеть упала');
    expect(mapProfileUpdateError(null).formError).toBe('Не удалось сохранить профиль');
  });
});
