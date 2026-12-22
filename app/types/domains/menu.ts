import type { ID, ISODateTime, MoneyCents } from '../common';

export interface Category {
  id: ID;
  tenantSlug: ID;
  name: string;
  slug: ID;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Иконка (iconify, формат `collection:name`); null — не задана. */
  icon: string | null;
}

export interface ModifierOption {
  id: ID;
  name: string;
  /** Изменение цены в копейках (может быть отрицательным). */
  priceDelta: MoneyCents;
  isDefault: boolean;
}

export interface ModifierGroup {
  id: ID;
  tenantSlug: ID;
  name: string;
  selectionType: 'single' | 'multiple';
  minSelections: number;
  maxSelections: number;
  required: boolean;
  options: ModifierOption[];
}

export interface Product {
  id: ID;
  tenantSlug: ID;
  categoryId: ID;
  slug: ID;
  name: string;
  description: string | null;
  imageUrl: string | null;
  /** Иконка (iconify, формат `collection:name`); null — не задана. */
  icon: string | null;
  basePrice: MoneyCents;
  /** Старая цена (скидка); null — нет акции. */
  oldPrice: MoneyCents | null;
  /** Время приготовления в минутах (backend: 1–180, дефолт 10). */
  preparationTimeMin: number;
  /** Вес в граммах; null — не указан. */
  weightGrams: number | null;
  /** Калорийность; null — не указана. */
  calories: number | null;
  isActive: boolean;
  /** Stop-list: товар скрыт с витрины, но остаётся в системе. */
  isStopList: boolean;
  sortOrder: number;
  modifierGroupIds: ID[];
  tags: string[];
  updatedAt: ISODateTime;
}

/** Товар вместе с полными группами модификаторов (для деталей/карточек). */
export interface ProductWithModifiers extends Product {
  modifierGroups: ModifierGroup[];
}

export interface ProductFilters {
  categoryId: ID | null;
  search: string;
  onlyAvailable: boolean;
  maxPrice: MoneyCents | null;
}

/* --------------------------- админ-CRUD payload'ы ---------------------------
 * Доменное представление форм (деньги — копейки integer). Конвертация в DTO
 * backend живёт в services/api/mappers (payloadToBody).
 */

export interface CategoryPayload {
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Иконка (iconify `collection:name`) или null — очищает; формат валидирует форма (A6). */
  icon: string | null;
}

export interface ProductPayload {
  categoryId: ID;
  name: string;
  slug: string;
  description: string | null;
  priceCents: MoneyCents;
  oldPriceCents: MoneyCents | null;
  imageUrl: string | null;
  /**
   * uuid НОВОГО фото из реестра файлов (backend резолвит его в URL):
   * undefined — не менять существующее фото, null — очистить,
   * строка — установить фото загруженного файла. Задаётся только при
   * свежей загрузке в форме (ImagePicker), иначе не отправляется.
   */
  imageId?: string | null;
  /** Иконка (iconify `collection:name`) или null — очищает; формат валидирует форма (A6). */
  icon: string | null;
  /** Время приготовления, минуты (1–180, дефолт 10). */
  preparationTimeMin: number;
  /** Вес, граммы (положительное целое или null). */
  weightGrams: number | null;
  /** Калорийность (положительное целое или null). */
  calories: number | null;
  isAvailable: boolean;
  sortOrder: number;
  tags: string[];
}

export interface ModifierPayload {
  name: string;
  isRequired: boolean;
  maxSelect: number;
}

export interface ModifierOptionPayload {
  name: string;
  priceDeltaCents: MoneyCents;
  isDefault: boolean;
}