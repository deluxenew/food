import { describe, expect, it } from 'vitest';
import foodIcons from '../../../app/assets/icons/food-icons.json';
import iconKeywords from '../../../app/assets/icons/icon-keywords.json';
import serviceIcons from '../../../app/assets/icons/service-icons.json';
import {
  DEFAULT_ICON,
  ICON_NAME_MAX_LENGTH,
  hasIcon,
  isValidIconName,
  resolveIconName,
} from '../../../app/utils/icons';

/** Иконки демо-сида backend (A2: assignDemoIcons) — subset обязан их знать. */
const DEMO_SEED_ICONS = [
  'fluent-emoji:burrito',
  'fluent-emoji:cup-with-straw',
  'fluent-emoji:jar',
  'fluent-emoji:bento-box',
  'fluent-emoji:taco',
  'fluent-emoji:falafel',
  'fluent-emoji:hot-pepper',
  'fluent-emoji:dumpling',
  'fluent-emoji:canned-food',
  'fluent-emoji:teacup-without-handle',
  'fluent-emoji:garlic',
  'fluent-emoji:cheese-wedge',
  'fluent-emoji:sandwich',
  'fluent-emoji:beverage-box',
  'fluent-emoji:party-popper',
];

const keywords = iconKeywords as Record<string, string[]>;

describe('isValidIconName', () => {
  it('принимает формат prefix:name как backend', () => {
    expect(isValidIconName('fluent-emoji:burrito')).toBe(true);
    expect(isValidIconName('fluent-color:food-24')).toBe(true);
    expect(isValidIconName('a:b')).toBe(true);
    expect(isValidIconName('x1:y2-3')).toBe(true);
  });

  it('отклоняет неверный формат', () => {
    expect(isValidIconName('Burrito')).toBe(false); // без префикса и заглавные
    expect(isValidIconName('fluent-emoji')).toBe(false); // без двоеточия
    expect(isValidIconName('fluent-emoji:')).toBe(false); // пустое имя
    expect(isValidIconName(':burrito')).toBe(false); // пустой префикс
    expect(isValidIconName('fluent-emoji:burrito:x')).toBe(false); // два двоеточия
    expect(isValidIconName('-foo:bar')).toBe(false); // дефис в начале сегмента
    expect(isValidIconName('foo-:bar')).toBe(false); // дефис в конце сегмента
    expect(isValidIconName('foo_bar:bar')).toBe(false); // подчёркивание
    expect(isValidIconName('fluent emoji:burrito')).toBe(false); // пробел
  });

  it('ограничивает длину 64 символа', () => {
    const name64 = `fluent-emoji:${'a'.repeat(ICON_NAME_MAX_LENGTH - 'fluent-emoji:'.length)}`;
    expect(name64).toHaveLength(ICON_NAME_MAX_LENGTH);
    expect(isValidIconName(name64)).toBe(true);
    expect(isValidIconName(`${name64}a`)).toBe(false);
  });

  it('отклоняет не-строки', () => {
    expect(isValidIconName(null)).toBe(false);
    expect(isValidIconName(undefined)).toBe(false);
    expect(isValidIconName(42)).toBe(false);
    expect(isValidIconName({})).toBe(false);
    expect(isValidIconName('')).toBe(false);
  });
});

describe('hasIcon / resolveIconName', () => {
  it('DEFAULT_ICON — валидное имя, известное subset', () => {
    expect(isValidIconName(DEFAULT_ICON)).toBe(true);
    expect(hasIcon(DEFAULT_ICON)).toBe(true);
    expect(resolveIconName(DEFAULT_ICON)).toBe(DEFAULT_ICON);
  });

  it('все демо-иконки backend-сида есть в subset', () => {
    for (const icon of DEMO_SEED_ICONS) {
      expect(hasIcon(icon), `${icon} отсутствует в subset`).toBe(true);
    }
  });

  it('известные имена проходят как есть, неизвестные → DEFAULT_ICON', () => {
    expect(resolveIconName('fluent-emoji:burrito')).toBe('fluent-emoji:burrito');
    expect(resolveIconName('fluent-emoji:not-a-real-icon')).toBe(DEFAULT_ICON);
    expect(resolveIconName('other-prefix:x')).toBe(DEFAULT_ICON);
  });

  it('невалидные и пустые значения → DEFAULT_ICON', () => {
    expect(resolveIconName('Bad Name')).toBe(DEFAULT_ICON);
    expect(resolveIconName(null)).toBe(DEFAULT_ICON);
    expect(resolveIconName(undefined)).toBe(DEFAULT_ICON);
    expect(resolveIconName('')).toBe(DEFAULT_ICON);
  });
});

describe('целостность офлайн-subset', () => {
  it('коллекции имеют корректные префиксы и данные иконок', () => {
    expect(foodIcons.prefix).toBe('fluent-emoji');
    expect(serviceIcons.prefix).toBe('fluent-color');
    for (const collection of [foodIcons, serviceIcons]) {
      for (const [name, icon] of Object.entries(collection.icons)) {
        expect(icon.width, `${collection.prefix}:${name}`).toBeGreaterThan(0);
        expect(icon.height, `${collection.prefix}:${name}`).toBeGreaterThan(0);
        expect(icon.body, `${collection.prefix}:${name}`).toMatch(/^<[a-z]/);
      }
    }
  });

  it('keyword-файл покрывает ровно имена обеих коллекций', () => {
    const subsetNames = new Set<string>([
      ...Object.keys(foodIcons.icons).map((name) => `fluent-emoji:${name}`),
      ...Object.keys(serviceIcons.icons).map((name) => `fluent-color:${name}`),
    ]);
    const keywordNames = new Set(Object.keys(keywords));
    expect(keywordNames).toEqual(subsetNames);
    for (const list of Object.values(keywords)) {
      expect(list.length).toBeGreaterThan(0);
      for (const word of list) {
        expect(word.length).toBeGreaterThan(0);
      }
    }
  });

  it('все имена subset проходят валидацию по backend-формату', () => {
    for (const name of Object.keys(keywords)) {
      expect(isValidIconName(name), name).toBe(true);
    }
  });
});