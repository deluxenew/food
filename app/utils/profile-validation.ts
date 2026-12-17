/**
 * Клиентская валидация формы профиля (B5) — зеркало backend zod
 * profileUpdateSchema (PATCH /auth/me, B1): name 1..200, email формат ≤200,
 * телефон ^\+?[0-9]{10,15}$. Плюс маппинг ошибок updateProfile в состояние
 * формы: 409 details.field → inline под email/phone, 401 → под currentPassword,
 * 422 details.issues → подсветка полей, прочее → общий profile-form-error.
 * mapAvatarUploadError (O1) — маппинг ошибок POST /auth/avatar в строку.
 */

/** Контракт телефона (тот же zod-regex, что на backend и в mock). */
export const PHONE_REGEX = /^\+?[0-9]{10,15}$/;

export interface ProfileFormValues {
  name: string;
  email: string;
  phone: string;
  currentPassword: string;
}

export type ProfileFieldName = 'name' | 'email' | 'phone' | 'currentPassword';
export type ProfileFormErrors = Partial<Record<ProfileFieldName, string>>;

export interface ProfileFormError {
  fieldErrors: ProfileFormErrors;
  formError: string | null;
}

const FIELD_NAMES: readonly string[] = ['name', 'email', 'phone', 'currentPassword'];

/** Нормализация телефона: пробелы/скобки/дефисы убраны, «+» сохранён (как backend/mock). */
export function normalizePhoneInput(phone: string): string {
  return phone.trim().replace(/[\s()-]/g, '');
}

/** Формат email — зеркало z.string().email().max(200). */
export function isValidProfileEmail(value: string): boolean {
  const email = value.trim();
  return email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/**
 * Валидация перед отправкой. Пустые email/phone = «не менять» (поле не
 * отправляется). Гейт пароля: аккаунт С паролем при изменении email/phone
 * требует currentPassword (backend ответит 401) — ошибка под полем пароля.
 */
export function validateProfileForm(
  values: ProfileFormValues,
  opts: { hasPassword: boolean; credentialsChanged: boolean },
): ProfileFormErrors {
  const errors: ProfileFormErrors = {};

  const name = values.name.trim();
  if (name.length < 1 || name.length > 200) errors.name = 'Имя: 1–200 символов';

  const email = values.email.trim();
  if (email && !isValidProfileEmail(email)) errors.email = 'Некорректный email';

  if (values.phone.trim() && !PHONE_REGEX.test(normalizePhoneInput(values.phone))) {
    errors.phone = 'Телефон: 10–15 цифр, например +7 900 000-00-00';
  }

  if (opts.hasPassword && opts.credentialsChanged && !values.currentPassword) {
    errors.currentPassword = 'Укажите текущий пароль';
  }
  return errors;
}

/**
 * Маппинг ошибки authApi.updateProfile (форма ApiError: code/status/details —
 * real-режим toApiError, mock-режим mockApiError) в состояние формы.
 */
export function mapProfileUpdateError(error: unknown): ProfileFormError {
  const candidate =
    typeof error === 'object' && error !== null
      ? (error as { code?: string; status?: number; message?: string; details?: unknown })
      : { message: '' };
  const status = candidate.status;
  const message = candidate.message ?? '';

  // 409 CONFLICT: email/phone занят глобально — inline под соответствующим полем.
  if (status === 409) {
    const details = candidate.details as { field?: string } | undefined;
    if (details?.field === 'email') return { fieldErrors: { email: 'Email уже занят' }, formError: null };
    if (details?.field === 'phone') return { fieldErrors: { phone: 'Телефон уже занят' }, formError: null };
    return { fieldErrors: {}, formError: message || 'Данные уже используются' };
  }

  // 401: гейт currentPassword — ошибка под паролем.
  if (status === 401) {
    return { fieldErrors: { currentPassword: message || 'Неверный текущий пароль' }, formError: null };
  }

  // 422: zod-issues — подсветка полей по path; refine без path → общий блок.
  if (status === 422) {
    const issues = (candidate.details as { issues?: Array<{ path: string; message: string }> } | undefined)?.issues;
    if (Array.isArray(issues)) {
      const fieldErrors: ProfileFormErrors = {};
      let rest: string | null = null;
      for (const issue of issues) {
        if (FIELD_NAMES.includes(issue.path)) {
          fieldErrors[issue.path as ProfileFieldName] = issue.message;
        } else {
          rest = issue.message;
        }
      }
      return { fieldErrors, formError: rest };
    }
  }

  return { fieldErrors: {}, formError: message || 'Не удалось сохранить профиль' };
}

/**
 * Маппинг ошибки authApi.uploadAvatar (O1, backend POST /auth/avatar) в
 * строку под полем загрузки: 413 — размер, 415 — формат, 422 — файл не
 * передан; прочее (сеть/401) — общий текст. Форма ApiError: code/status.
 */
export function mapAvatarUploadError(error: unknown): string {
  const candidate =
    typeof error === 'object' && error !== null
      ? (error as { code?: string; status?: number; message?: string })
      : { message: '' };
  if (candidate.status === 413 || candidate.code === 'FILE_TOO_LARGE') return 'Файл больше 5 МБ';
  if (candidate.status === 415 || candidate.code === 'FILE_TYPE_INVALID') return 'Допустимы только JPEG, PNG или WebP';
  if (candidate.status === 422 || candidate.code === 'VALIDATION_ERROR') return 'Файл не передан';
  return candidate.message || 'Не удалось загрузить аватар';
}
