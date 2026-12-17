/**
 * Иконки Iconify для меню (A4).
 *
 * Имя иконки — строка вида `prefix:name` (например `fluent-emoji:burrito`),
 * максимум 64 символа — тот же формат, что валидирует backend (menu.dto).
 * Невалидное или неизвестное имя (нет в офлайн-subset) → DEFAULT_ICON.
 *
 * Subset собирается скриптом scripts/build-icons.mjs (`npm run icons:subset`)
 * и коммитится в app/assets/icons/ — приложение работает офлайн, без
 * запросов к api.iconify.design.
 */

import foodIcons from '../assets/icons/food-icons.json';
import serviceIcons from '../assets/icons/service-icons.json';

/** Иконка по умолчанию (есть в service-icons.json). */
export const DEFAULT_ICON = 'fluent-color:food-24';

/** Максимальная длина имени иконки (совпадает с backend-лимитом). */
export const ICON_NAME_MAX_LENGTH = 64;

/** Формат `prefix:name`, как на backend: нижний латиниц/цифры/дефисы. */
const ICON_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Все имена из офлайн-subset (обе коллекции), для быстрой проверки «известности». */
const REGISTERED_ICONS = new Set<string>([
  ...Object.keys(foodIcons.icons).map((name) => `fluent-emoji:${name}`),
  ...Object.keys(serviceIcons.icons).map((name) => `fluent-color:${name}`),
]);

/** Имя проходит backend-формат: `prefix:name`, ≤64 символов. */
export function isValidIconName(name: unknown): boolean {
  return (
    typeof name === 'string' &&
    name.length <= ICON_NAME_MAX_LENGTH &&
    ICON_NAME_PATTERN.test(name)
  );
}

/** Иконка известна приложению (есть в офлайн-subset). */
export function hasIcon(name: string): boolean {
  return REGISTERED_ICONS.has(name);
}

/**
 * Имя для рендера: валидное и известное → как есть; иначе → DEFAULT_ICON.
 * Единая точка для AppIcon и пикера (A5/A6).
 */
export function resolveIconName(name: string | null | undefined): string {
  if (!isValidIconName(name) || !hasIcon(name as string)) return DEFAULT_ICON;
  return name as string;
}