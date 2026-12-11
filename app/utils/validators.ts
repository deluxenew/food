/** Простые валидаторы форм (без внешних зависимостей). */

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

/** Принимает digits-форму 10-11 цифр или международный формат. */
export function isPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 12;
}

export function isRequired(value: string | null | undefined): boolean {
  return Boolean(value && value.trim().length > 0);
}

export function minLength(value: string, min: number): boolean {
  return value.trim().length >= min;
}

/** Нормализация slug: строчные буквы, дефисы. */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9а-яё0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '');
}