import type { ID, ISODateTime, MoneyCents } from '../common';

export interface Category {
  id: ID;
  tenantSlug: ID;
  name: string;
  slug: ID;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  imageUrl: string | null;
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
  basePrice: MoneyCents;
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