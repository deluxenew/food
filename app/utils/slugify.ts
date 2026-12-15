/**
 * Slug для сущностей меню (категории/товары).
 *
 * Контракт backend: /^[a-z0-9][a-z0-9-]{0,98}[a-z0-9]$/ — длина 2–100,
 * только нижний латиниц/цифры/дефис, без дефисов на краях.
 * Русские имена транслитерируются (кириллица → латиница), пробелы и
 * пунктуация схлопываются в дефисы.
 */

const TRANSLIT_MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

/** Максимальная длина slug (varchar(100) на backend). */
export const MENU_SLUG_MAX_LENGTH = 100;

const MENU_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,98}[a-z0-9]$/;

/**
 * Произвольное имя → кандидат в slug. Пустая строка, если результат
 * не проходит валидацию (например, «!!!» → '').
 */
export function slugify(input: string, maxLength: number = MENU_SLUG_MAX_LENGTH): string {
  const slug = input
    .toLowerCase()
    .split('')
    .map((char) => TRANSLIT_MAP[char] ?? char)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/, '');
  return isValidMenuSlug(slug) ? slug : '';
}

/** Slug валиден для backend (длина 2–100, допустимый алфавит). */
export function isValidMenuSlug(slug: string): boolean {
  return MENU_SLUG_PATTERN.test(slug);
}