/** Простые валидаторы форм (без внешних зависимостей). */

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

/** Принимает digits-форму 10-11 цифр или международный формат. */
export function isPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 12;
}

/** Телефон инвайта персонала — паритет backend staffInviteSchema: опциональный + и 10–15 цифр. */
export function isInvitePhone(value: string): boolean {
  return /^\+?[0-9]{10,15}$/.test(value.trim());
}

export function isRequired(value: string | null | undefined): boolean {
  return Boolean(value && value.trim().length > 0);
}

export function minLength(value: string, min: number): boolean {
  return value.trim().length >= min;
}

/** Нормализация slug — см. utils/slugify.ts (транслитерация + валидация). */