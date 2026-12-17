// @vitest-environment happy-dom
import { mount, flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import IconPicker from '../../../app/components/domain/menu/IconPicker.vue';
import { buildIconSearchUrl } from '../../../app/utils/iconify-api';

/**
 * IconPicker (A5): выбор иконки из локального offline-subset.
 * AppIcon stays a stub — проверка поведения (поиск/эмиты), не SVG-рендера
 * (рендер subset покрыт e2e icons-offline).
 * O3: мок-режим по умолчанию (тумблер скрыт); в реальном режиме проверяем
 * debounce/отмену/fallback и предупреждение про витрину.
 */
const { mockModeState } = vi.hoisted(() => ({ mockModeState: { value: true } }));
vi.mock('../../../app/services/mock/mockMode', () => ({ isMockMode: () => mockModeState.value }));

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
    mockModeState.value = true;
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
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

  it('mock-режим: тумблер скрыт и поиск не обращается к Iconify API', async () => {
    const wrapper = mountPicker();
    expect(wrapper.find('[data-testid="icon-remote-toggle"]').exists()).toBe(false);
    await typeSearch(wrapper, 'сыр');
    expect(vi.mocked(globalThis.fetch)).not.toHaveBeenCalled();
  });

  it('реальный режим: тумблер включает поиск, превью remote-иконки — SVG <img>', async () => {
    mockModeState.value = false;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ icons: ['noto:pizza', 'fluent-emoji-flat:taco'] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const wrapper = mountPicker();

    const toggle = wrapper.get('[data-testid="icon-remote-toggle"]');
    expect(toggle.attributes('aria-checked')).toBe('false');
    await toggle.trigger('click');
    expect(wrapper.get('[data-testid="icon-remote-toggle"]').attributes('aria-checked')).toBe('true');

    await wrapper.get('[data-testid="icon-search"]').setValue('pizza');
    await vi.advanceTimersByTimeAsync(350);
    await flushPromises();
    await nextTick();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe(buildIconSearchUrl('pizza'));
    expect(fetchMock.mock.calls[0]![1]).toEqual(expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(wrapper.get('[data-testid="icon-remote-preview"]').attributes('src')).toBe(
      'https://api.iconify.design/noto/pizza.svg',
    );
    expect(wrapper.get('[data-testid="icon-count"]').text()).toBe('Найдено: 2');
  });

  it('выбор имени вне subset — предупреждение про витрину и scripts/build-icons.mjs', async () => {
    mockModeState.value = false;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ icons: ['noto:pizza'] }) }),
    );
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="icon-remote-toggle"]').trigger('click');
    await wrapper.get('[data-testid="icon-search"]').setValue('pizza');
    await vi.advanceTimersByTimeAsync(350);
    await flushPromises();
    await nextTick();

    await wrapper.get('[data-testid="icon-option-noto-pizza"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['noto:pizza']);
    const warning = wrapper.get('[data-testid="icon-remote-warning"]').text();
    expect(warning).toContain('иконка по умолчанию');
    expect(warning).toContain('scripts/build-icons.mjs');
    expect(warning).toContain('npm run icons:subset');
    // Никакой автоматической записи в subset нет — только совет в тексте.
    expect(warning).toContain('внесите имя');
  });

  it('выбор локальной иконки не показывает предупреждение', async () => {
    mockModeState.value = false;
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="icon-remote-toggle"]').trigger('click');
    await wrapper.get('[data-testid="icon-option-fluent-emoji-burrito"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['fluent-emoji:burrito']);
    expect(wrapper.find('[data-testid="icon-remote-warning"]').exists()).toBe(false);
  });

  it('ошибка Iconify API — предупреждение и fallback на локальный subset', async () => {
    mockModeState.value = false;
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="icon-remote-toggle"]').trigger('click');
    await typeSearch(wrapper, 'сыр');
    await vi.advanceTimersByTimeAsync(350);
    await flushPromises();
    await nextTick();

    expect(wrapper.get('[data-testid="icon-remote-error"]').text()).toContain('локальный набор');
    expect(wrapper.find('[data-testid="icon-option-fluent-emoji-cheese-wedge"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="icon-remote-preview"]').exists()).toBe(false);
  });
});