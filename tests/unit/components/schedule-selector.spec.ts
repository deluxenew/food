// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ScheduleSelector from '../../../app/components/domain/orders/ScheduleSelector.vue';

/**
 * ScheduleSelector: пресеты «как можно скорее»/+30м/+1ч/+2ч/+4ч.
 * Модель — ISO-8601 UTC или null (asap → scheduledAt не отправляется).
 */

describe('ScheduleSelector', () => {
  it('рендерит 5 пресетов, asap выбран по умолчанию', () => {
    const wrapper = mount(ScheduleSelector, { props: { modelValue: null } });

    expect(wrapper.findAll('button[data-testid^="schedule-"]')).toHaveLength(5);
    expect(wrapper.get('[data-testid="schedule-asap"]').attributes('aria-pressed')).toBe('true');
    expect(wrapper.get('[data-testid="schedule-1h"]').attributes('aria-pressed')).toBe('false');
    expect(wrapper.text()).toContain('Когда получить заказ');
  });

  it('клик по пресету отдаёт ISO-8601 UTC в модель', () => {
    const wrapper = mount(ScheduleSelector, { props: { modelValue: null } });

    void wrapper.get('[data-testid="schedule-1h"]').trigger('click');

    const emitted = wrapper.emitted('update:modelValue');
    expect(emitted).toHaveLength(1);
    const value = emitted?.[0]?.[0];
    expect(typeof value).toBe('string');
    expect(new Date(value as string).toISOString()).toBe(value);
  });

  it('asap-клик сбрасывает модель в null', () => {
    const wrapper = mount(ScheduleSelector, {
      props: { modelValue: '2026-12-13T11:00:00.000Z' },
    });

    void wrapper.get('[data-testid="schedule-asap"]').trigger('click');

    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toBeNull();
  });

  it('выбранный слот показывает готовность ко времени', () => {
    const wrapper = mount(ScheduleSelector, {
      props: { modelValue: '2026-12-13T11:00:00.000Z' },
    });

    expect(wrapper.text()).toContain('ко времени');
  });
});