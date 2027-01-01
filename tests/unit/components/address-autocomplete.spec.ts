// @vitest-environment happy-dom
import { mount, flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AddressAutocomplete from '../../../app/components/domain/orders/AddressAutocomplete.vue';

/**
 * AddressAutocomplete: debounce 350 мс, q<2 → без запроса, выбор подсказки —
 * текст+координаты (emit pick), ручной ввод сбрасывает координаты
 * (emit clear-coords). geoApi мок — компонент не ходит в сеть.
 */

const autocomplete = vi.fn();

vi.mock('../../../app/services/api/endpoints/geo', () => ({
  geoApi: {
    autocomplete: (...args: unknown[]) => autocomplete(...args),
  },
}));

function mountField() {
  return mount(AddressAutocomplete, { props: { modelValue: '', label: 'Адрес доставки' } });
}

/** Ввести текст и дождаться debounce (350 мс) + промисов. */
async function typeAndSettle(wrapper: ReturnType<typeof mountField>, value: string): Promise<void> {
  await wrapper.get('input').setValue(value);
  await vi.advanceTimersByTimeAsync(350);
  await flushPromises();
}

beforeEach(() => {
  vi.useFakeTimers();
  autocomplete.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('AddressAutocomplete', () => {
  it('q короче 2 символов: запроса нет, подсказок нет', async () => {
    const wrapper = mountField();

    await typeAndSettle(wrapper, 'м');

    expect(autocomplete).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="address-suggestions"]').exists()).toBe(false);
  });

  it('длинный запрос после debounce показывает подсказки', async () => {
    autocomplete.mockResolvedValueOnce([
      { label: 'Москва, Тверская улица, 1', lat: 55.7645, lon: 37.6102 },
    ]);
    const wrapper = mountField();

    await typeAndSettle(wrapper, 'Тверская');

    expect(autocomplete).toHaveBeenCalledTimes(1);
    expect(autocomplete).toHaveBeenCalledWith('Тверская');
    expect(wrapper.get('[data-testid="address-suggestion"]').text()).toContain('Тверская улица');
  });

  it('выбор подсказки ставит текст и эмитит координаты', async () => {
    autocomplete.mockResolvedValueOnce([
      { label: 'Москва, Арбат, 10', lat: 55.752, lon: 37.5877 },
    ]);
    const wrapper = mountField();

    await typeAndSettle(wrapper, 'Арбат');
    await wrapper.get('[data-testid="address-suggestion"]').trigger('click');

    // Текст поля — подпись подсказки.
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toBe('Москва, Арбат, 10');
    // Координаты ушли наверх (CheckoutForm кладёт их в заказ).
    expect(wrapper.emitted('pick')?.[0]?.[0]).toEqual({ lat: 55.752, lon: 37.5877 });
    // Список закрыт.
    expect(wrapper.find('[data-testid="address-suggestions"]').exists()).toBe(false);
  });

  it('ручной ввод эмитит clear-coords (координаты сбрасываются)', async () => {
    autocomplete.mockResolvedValue([]);
    const wrapper = mountField();

    await wrapper.get('input').setValue('Ленина');

    const events = Object.keys(wrapper.emitted());
    expect(events).toContain('clearCoords');
  });

  it('пустой ответ — список не показывается', async () => {
    autocomplete.mockResolvedValueOnce([]);
    const wrapper = mountField();

    await typeAndSettle(wrapper, 'абракадабра');

    expect(wrapper.find('[data-testid="address-suggestions"]').exists()).toBe(false);
  });
});