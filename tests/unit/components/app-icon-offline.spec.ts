// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AppIcon from '../../../app/components/ui/AppIcon.vue';
import { DEFAULT_ICON } from '../../../app/utils/icons';

/**
 * O3 (проверка витрины): AppIcon рендерит только офлайн-subset + DEFAULT_ICON
 * и НИКОГДА не обращается к api.iconify.design / network. Расширенный поиск
 * живёт только в админ-пикере (IconPicker) в реальном режиме.
 */
// У @iconify/vue Icon нет name — stub по имени не срабатывает, мокаем модуль.
// vi.mock hoisted vitest'ом, поэтому объявление после импортов допустимо.
vi.mock('@iconify/vue', () => ({
  Icon: { props: ['icon', 'width', 'height'], template: '<svg :data-icon="icon" />' },
}));

function iconName(name: string | null): string {
  const wrapper = mount(AppIcon, { props: { name } });
  return wrapper.get('svg').attributes('data-icon') ?? '';
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AppIcon — витрина работает офлайн (O3)', () => {
  it('известное имя из subset рендерится как есть', () => {
    expect(iconName('fluent-emoji:burrito')).toBe('fluent-emoji:burrito');
    expect(iconName('fluent-color:food-24')).toBe('fluent-color:food-24');
  });

  it('имя вне subset и невалидное → DEFAULT_ICON', () => {
    expect(iconName('noto:pizza')).toBe(DEFAULT_ICON);
    expect(iconName('fluent-emoji:not-a-real-icon')).toBe(DEFAULT_ICON);
    expect(iconName(null)).toBe(DEFAULT_ICON);
  });

  it('рендер иконки не вызывает fetch (нет запросов к Iconify API)', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    iconName('fluent-emoji:burrito');
    iconName('noto:pizza');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
