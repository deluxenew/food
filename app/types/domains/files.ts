/**
 * Домен файлов: централизованное хранилище тенанта (реестр backend
 * /tenant/files). Категории зеркалят backend FILE_CATEGORIES (files.dto.ts).
 */

import type { ID, ISODateTime } from '../common';

/** Категории файлов — единый источник для типов, фильтра и подписей UI. */
export const FILE_CATEGORIES = ['menu', 'avatar', 'logo', 'banner', 'other'] as const;

export type FileCategory = (typeof FILE_CATEGORIES)[number];

/** Русские подписи категорий (фильтр/карточки FileManager). */
export const FILE_CATEGORY_LABELS: Record<FileCategory, string> = {
  menu: 'Меню',
  avatar: 'Аватары',
  logo: 'Лого',
  banner: 'Баннеры',
  other: 'Прочее',
};

/** Запись реестра (backend FileRecord; внутренний ключ провайдера не наружу). */
export interface FileRecord {
  id: ID;
  category: FileCategory;
  /** Публичный URL файла (mock-режим — data URL). */
  url: string;
  contentType: string;
  sizeBytes: number;
  /** Имя исходного файла; null — не передано при загрузке. */
  originalName: string | null;
  createdAt: ISODateTime;
}

/** Сводка использования хранилища тенанта (основа квоты, фаза 5). */
export interface FileUsage {
  usedBytes: number;
  fileCount: number;
}
