// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import IconPicker from '../../../app/components/domain/menu/IconPicker.vue';

/**
 * IconPicker (A5): выбор иконки из локального offline-subset.
 * AppIcon stays a stub — проверка поведения (поиск/эмиты), не SVG-рендера
 * (рендер subset покрыт e2e icons-offline).
 */
function mountPicker(props: { modelValue?: string | null } = {}) {
  return mount(IconPicker, {
    props,
    global: { stubs: { AppIcon: true } },
  });
}

/** Ввести запрос и дождаться debounce (200 мс). */
async function typeSearch(wrapper: ReturnType<typeof mountPicker>, value: string): Promise<void> {
  await wrapper.get('[data-testid="icon-search"]').setValue(value);
  await nextTick();
  await vi.advanceTimersByTimeAsync(250);
  await nextTick();
}

describe('IconPicker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('пустой выбор показывает подсказку, выбранный — превью и имя', () => {
    const empty = mountPicker();
    expect(empty.find('[data-testid="icon-selected"]').exists()).toBe(false);
    expect(empty.text()).toContain('Иконка не выбрана');

    const selected = mountPicker({ modelValue: 'fluent-emoji:burrito' });
    expect(selected.get('[data-testid="icon-selected"]').text()).toContain('fluent-emoji:burrito');
    expect(selected.get('[data-testid="icon-clear"]').text()).toBe('Убрать');
  });

  it('поиск по русскому ключевому слову находит иконку', async () => {
    const wrapper = mountPicker();
    // Изначально показаны иконки активного набора (Еда).
    expect(wrapper.find('[data-testid="icon-option-fluent-emoji-burrito"]').exists()).toBe(true);

    await typeSearch(wrapper, 'сыр');
    // «сыр» есть только у cheese-wedge (см. icon-keywords.json).
    expect(wrapper.find('[data-testid="icon-option-fluent-emoji-cheese-wedge"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="icon-option-fluent-emoji-burrito"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="icon-count"]').text()).toBe('Найдено: 1');
  });

  it('выбор опции эмитит полное имя с префиксом', async () => {
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="icon-option-fluent-emoji-burrito"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['fluent-emoji:burrito']);
  });

  it('«Убрать» эмитит null', async () => {
    const wrapper = mountPicker({ modelValue: 'fluent-color:food-24' });
    await wrapper.get('[data-testid="icon-clear"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([null]);
  });

  it('нулевой результат поиска — пустое состояние без опций', async () => {
    const wrapper = mountPicker();
    await typeSearch(wrapper, 'ззз-нет-такого');
    expect(wrapper.findAll('[role="option"]').length).toBe(0);
    expect(wrapper.get('[data-testid="icon-count"]').text()).toBe('Найдено: 0');
    expect(wrapper.text()).toContain('Ничего не найдено');
  });

  it('таб переключает набор и сбрасывает пагинацию', async () => {
    const wrapper = mountPicker();
    // В Еда иконок 128 > 64 — есть «Показать ещё».
    expect(wrapper.get('[data-testid="icon-show-more"]').exists()).toBe(true);

    await wrapper.get('[data-testid="icon-tab-fluent-color"]').trigger('click');
    expect(wrapper.find('[data-testid="icon-option-fluent-color-food-24"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="icon-option-fluent-emoji-burrito"]').exists()).toBe(false);
    // В Служебных 44 иконки — «Показать ещё» не нужна.
    expect(wrapper.find('[data-testid="icon-show-more"]').exists()).toBe(false);
  });
});