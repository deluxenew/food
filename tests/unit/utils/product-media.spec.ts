import { describe, expect, it } from 'vitest';
import { DEFAULT_ICON } from '../../../app/utils/icons';
import { resolveProductMedia } from '../../../app/utils/product-media';

/**
 * A7: fallback-логика медиа-блока витрины «фото > иконка > default».
 * Единая точка для ProductCard и ProductDetail (app/utils/product-media.ts).
 */
describe('resolveProductMedia: приоритеты медиа товара', () => {
  it('фото приоритетнее иконки — kind=photo, URL фото', () => {
    const media = resolveProductMedia({
      imageUrl: 'https://cdn.example/burger.png',
      icon: 'fluent-emoji:burrito',
    });
    expect(media.kind).toBe('photo');
    expect(media.imageUrl).toBe('https://cdn.example/burger.png');
  });

  it('фото без иконки — kind=photo', () => {
    const media = resolveProductMedia({ imageUrl: 'https://cdn.example/photo.png', icon: null });
    expect(media.kind).toBe('photo');
    expect(media.imageUrl).toBe('https://cdn.example/photo.png');
  });

  it('без фото, иконка задана — kind=icon, имя как есть', () => {
    const media = resolveProductMedia({ imageUrl: null, icon: 'fluent-emoji:taco' });
    expect(media.kind).toBe('icon');
    expect(media.imageUrl).toBeNull();
    expect(media.iconName).toBe('fluent-emoji:taco');
  });

  it('без фото и без иконки — kind=icon, DEFAULT_ICON', () => {
    const media = resolveProductMedia({ imageUrl: null, icon: null });
    expect(media.kind).toBe('icon');
    expect(media.iconName).toBe(DEFAULT_ICON);
  });

  it('неизвестное имя иконки — fallback на DEFAULT_ICON', () => {
    const media = resolveProductMedia({ imageUrl: null, icon: 'fluent-emoji:not-exists' });
    expect(media.kind).toBe('icon');
    expect(media.iconName).toBe(DEFAULT_ICON);
  });

  it('невалидный формат имени — fallback на DEFAULT_ICON', () => {
    const media = resolveProductMedia({ imageUrl: null, icon: 'not a valid icon name!' });
    expect(media.iconName).toBe(DEFAULT_ICON);
  });

  it('пустая строка imageUrl считается отсутствием фото', () => {
    const media = resolveProductMedia({ imageUrl: '', icon: 'fluent-emoji:jar' });
    expect(media.kind).toBe('icon');
    expect(media.iconName).toBe('fluent-emoji:jar');
  });
});