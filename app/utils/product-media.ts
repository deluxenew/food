/**
 * Медиа-блок товара (A7): единая fallback-логика «фото > иконка > default».
 *
 * Фото (imageUrl) приоритетнее иконки; без фото — плитка иконки, где имя
 * резолвится через resolveIconName (невалидное/неизвестное → DEFAULT_ICON).
 * Общая точка для ProductCard и ProductDetail, чтобы витрина и карточка
 * не расходились в приоритетах.
 */
import type { Product } from '../types/domains/menu';
import { resolveIconName } from './icons';

/** kind='photo': фото задано. */
export interface ProductPhotoMedia {
  kind: 'photo';
  imageUrl: string;
  /** Имя иконки для рендера: всегда валидное (с fallback на DEFAULT_ICON). */
  iconName: string;
}

/** kind='icon': фото нет — плитка иконки. */
export interface ProductIconMedia {
  kind: 'icon';
  imageUrl: null;
  iconName: string;
}

/** Медиа товара: дискриминированный union — шаблон сужает по kind. */
export type ProductMedia = ProductPhotoMedia | ProductIconMedia;

/** Приоритеты медиа: фото, иначе иконка (с резолвом и default). */
export function resolveProductMedia(
  product: Pick<Product, 'imageUrl' | 'icon'>,
): ProductMedia {
  const iconName = resolveIconName(product.icon);
  if (product.imageUrl) {
    return { kind: 'photo', imageUrl: product.imageUrl, iconName };
  }
  return { kind: 'icon', imageUrl: null, iconName };
}