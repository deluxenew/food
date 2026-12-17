/**
 * Клиентская валидация и маппинг ошибок O2 (POST /auth/password-change и
 * /auth/password-set) — зеркало backend zod-схем (newPassword 8–200) и
 * ApiError-конверта (401 — неверный текущий, 422 — короткий пароль/не тот тип
 * аккаунта; детали zod приходят в details.issues).
 */

/** Те же лимиты, что в backend dto/auth.dto.ts (register/reset/password-*). */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 200;

export interface PasswordFormValues {
  currentPassword: string;
  newPassword: string;
}

export type PasswordFieldName = 'currentPassword' | 'newPassword';
export type PasswordFormErrors = Partial<Record<PasswordFieldName, string>>;

export interface PasswordFormError {
  fieldErrors: PasswordFormErrors;
  formError: string | null;
}

/**
 * Валидация перед отправкой: у парольного аккаунта текущий пароль обязателен;
 * новый — 8–200 символов (без trim — как z.string().min(8).max(200)).
 */
export function validatePasswordForm(
  values: PasswordFormValues,
  opts: { hasPassword: boolean },
): PasswordFormErrors {
  const errors: PasswordFormErrors = {};
  if (opts.hasPassword && !values.currentPassword) {
    errors.currentPassword = 'Укажите текущий пароль';
  }
  const length = values.newPassword.length;
  if (length < PASSWORD_MIN_LENGTH || length > PASSWORD_MAX_LENGTH) {
    errors.newPassword = `Пароль — от ${PASSWORD_MIN_LENGTH} до ${PASSWORD_MAX_LENGTH} символов`;
  }
  return errors;
}

/**
 * Маппинг ApiError (code/status/details) в состояние формы:
 *  - 401 → под «Текущий пароль»;
 *  - 422 с details.issues (zod) → под соответствующее поле;
 *  - 422 с сообщением backend (не тот тип аккаунта) → общий formError;
 *  - прочее (сеть) → общий formError.
 */
export function mapPasswordError(error: unknown): PasswordFormError {
  const candidate =
    typeof error === 'object' && error !== null
      ? (error as { code?: string; status?: number; message?: string; details?: unknown })
      : { message: '' };
  const status = candidate.status;
  const message = candidate.message ?? '';

  if (status === 401) {
    return { fieldErrors: { currentPassword: message || 'Неверный текущий пароль' }, formError: null };
  }

  if (status === 422 || candidate.code === 'VALIDATION_ERROR') {
    const issues = (candidate.details as { issues?: Array<{ path: string; message: string }> } | undefined)?.issues;
    if (Array.isArray(issues)) {
      const fieldErrors: PasswordFormErrors = {};
      let rest: string | null = null;
      for (const issue of issues) {
        if (issue.path === 'currentPassword' || issue.path === 'newPassword') {
          fieldErrors[issue.path] = issue.message;
        } else {
          rest = issue.message;
        }
      }
      if (Object.keys(fieldErrors).length > 0 || rest) return { fieldErrors, formError: rest };
    }
    // Mock/backend-business message: «У аккаунта нет пароля…», «уже есть пароль…».
    // Сообщение про длину показываем под полем нового пароля.
    if (/8 символов|минимум 8|short/i.test(message)) {
      return { fieldErrors: { newPassword: message }, formError: null };
    }
    return { fieldErrors: {}, formError: message || 'Проверьте пароль' };
  }

  return { fieldErrors: {}, formError: message || 'Не удалось сохранить пароль' };
}
