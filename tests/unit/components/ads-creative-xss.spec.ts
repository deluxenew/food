// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import BannerCreative from '../../../app/components/domain/ads/BannerCreative.vue';
import PopupCreative from '../../../app/components/domain/ads/PopupCreative.vue';
import type { AdCreative } from '../../../app/types/domains/ads';

/**
 * S7: BannerCreative/PopupCreative рендерят targetUrl в href —
 * javascript:/data: не рендерятся (stored XSS), https и внутренние
 * relative-маршруты (mock-режим) рендерятся.
 */
function creative(targetUrl: string | null): AdCreative {
  return {
    id: 'creative-1',
    type: 'banner',
    title: 'Акция',
    description: null,
    imageUrl: null,
    targetUrl,
    payload: null,
  };
}

describe('BannerCreative — S7 XSS-фильтр targetUrl', () => {
  it('javascript: targetUrl — ссылки НЕТ (не рендерится)', () => {
    const wrapper = mount(BannerCreative, { props: { creative: creative('javascript:alert(1)') } });
    expect(wrapper.find('a').exists()).toBe(false);
    expect(wrapper.find('[data-testid="banner-creative"]').exists()).toBe(true);
  });

  it('data: targetUrl — ссылки НЕТ', () => {
    const wrapper = mount(BannerCreative, { props: { creative: creative('data:text/html,<script>alert(1)</script>') } });
    expect(wrapper.find('a').exists()).toBe(false);
  });

  it('https targetUrl — ссылка с href=https://...', () => {
    const wrapper = mount(BannerCreative, { props: { creative: creative('https://example.com/promo') } });
    const link = wrapper.get('a');
    expect(link.attributes('href')).toBe('https://example.com/promo');
  });

  it('relative-маршрут (mock) — ссылка проходит', () => {
    const wrapper = mount(BannerCreative, { props: { creative: creative('/client/menu') } });
    expect(wrapper.get('a').attributes('href')).toBe('/client/menu');
  });

  it('null targetUrl — ссылки нет (как и раньше)', () => {
    const wrapper = mount(BannerCreative, { props: { creative: creative(null) } });
    expect(wrapper.find('a').exists()).toBe(false);
  });
});

describe('PopupCreative — S7 XSS-фильтр targetUrl', () => {
  it('javascript: targetUrl — ссылки НЕТ', () => {
    const wrapper = mount(PopupCreative, { props: { creative: creative('javascript:alert(1)') } });
    expect(wrapper.find('a').exists()).toBe(false);
    expect(wrapper.find('[data-testid="popup-creative"]').exists()).toBe(true);
  });

  it('https targetUrl — ссылка с href=https://...', () => {
    const wrapper = mount(PopupCreative, { props: { creative: creative('https://example.com/promo') } });
    expect(wrapper.get('a').attributes('href')).toBe('https://example.com/promo');
  });

  it('relative-маршрут (mock) — ссылка проходит', () => {
    const wrapper = mount(PopupCreative, { props: { creative: creative('/promo/my-home-3d') } });
    expect(wrapper.get('a').attributes('href')).toBe('/promo/my-home-3d');
  });
});