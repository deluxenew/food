/**
 * Mock-репозиторий файлов: реестр хранилища тенанта (parity с backend
 * /tenant/files: upload/list/usage/remove + резолв imageId для меню).
 *
 * URL файла — data URL (в real-режиме backend отдаёт публичный URL
 * провайдера). Реестр живёт в sessionStorage (per-tab), как снапшоты
 * menuRepository/authRepository; в Node-среде (юнит-тесты) персистентность
 * отключается. Демо-данные не сеются: файл-менеджер стартует пустым.
 */

import type { FileCategory, FileRecord, FileUsage } from '../../../types/domains/files';
import { MockNotFoundError, simulateLatency } from '../mockMode';
import { safeUUID } from '../../../utils/uuid';

/** Лимит размера — mirror multer-лимита backend (5 МБ). */
const MAX_FILE_SIZE = 5 * 1024 * 1024;

/**
 * Квота хранилища (фаза 5) — mirror backend `tenant_settings.max_storage_bytes`
 * (дефолт 1 ГиБ; 0 = безлиммит). В mock нет per-tenant настроек — все тенанты
 * с дефолтной квотой (parity с демо-сидом backend).
 */
export const DEFAULT_STORAGE_QUOTA_BYTES = 1024 ** 3;

/** Whitelist MIME — mirror assertImageFile backend (magic bytes там, не здесь). */
const ACCEPTED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

const FILES_STORAGE_KEY = 'sp_mock_files_v1';

/** Запись реестра + тенант (наружу tenantSlug не отдаётся — паритет с backend). */
interface MockFileEntry extends FileRecord {
  tenantSlug: string;
}

const entries: MockFileEntry[] = [];

function hydrateFromStorage(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(FILES_STORAGE_KEY);
    if (!raw) return;
    const snapshot = JSON.parse(raw) as unknown;
    if (Array.isArray(snapshot)) {
      entries.splice(0, entries.length, ...(snapshot as MockFileEntry[]));
    }
  } catch {
    // Повреждённый снапшот — работаем с пустым реестром.
  }
}

function persist(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // квота (data URL крупные) — персистентность отключается, UX не ломаем.
  }
}

hydrateFromStorage();

/**
 * Ошибка в форме ApiError (code/message/status/details) — паритет с
 * toApiError реального API (локальная копия хелпера authRepository).
 */
function mockApiError(code: string, message: string, status?: number, details?: unknown): Error {
  const error = new Error(message) as Error & { code: string; status?: number; details?: unknown };
  error.code = code;
  error.status = status;
  error.details = details;
  return error;
}

/**
 * File → data URL. В браузере — FileReader; в Node (юнит-тесты) —
 * arrayBuffer + base64 (локальная копия хелпера authRepository).
 */
function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
      reader.readAsDataURL(file);
      return;
    }
    void file
      .arrayBuffer()
      .then((buffer) => resolve(`data:${file.type};base64,${Buffer.from(buffer).toString('base64')}`))
      .catch(() => reject(new Error('Не удалось прочитать файл')));
  });
}

/** Entry → доменная запись (tenantSlug наружу не уходит — паритет с FileRecord). */
function toRecord(entry: MockFileEntry): FileRecord {
  return {
    id: entry.id,
    category: entry.category,
    url: entry.url,
    contentType: entry.contentType,
    sizeBytes: entry.sizeBytes,
    originalName: entry.originalName,
    createdAt: entry.createdAt,
  };
}

export const filesRepository = {
  /** Список живых файлов тенанта (фильтр категории), новые первыми — parity GET /tenant/files. */
  async list(tenantSlug: string, category?: FileCategory): Promise<FileRecord[]> {
    await simulateLatency(60);
    return entries
      .filter((entry) => entry.tenantSlug === tenantSlug && (!category || entry.category === category))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toRecord);
  },

  /** Сводка: суммарный размер и число живых файлов — parity GET /tenant/files/usage. */
  async getUsage(tenantSlug: string): Promise<FileUsage> {
    await simulateLatency(40);
    const live = entries.filter((entry) => entry.tenantSlug === tenantSlug);
    return {
      usedBytes: live.reduce((sum, entry) => sum + entry.sizeBytes, 0),
      fileCount: live.length,
    };
  },

  /**
   * Загрузка: валидация (размер → MIME, порядок как assertImageFile backend)
   * → квота хранилища (фаза 5, как FilesService.upload backend) → data URL
   * → запись реестра. Ошибки: 413 FILE_TOO_LARGE, 415 FILE_TYPE_INVALID,
   * 422 STORAGE_QUOTA_EXCEEDED {usedBytes, maxBytes, attemptedBytes} —
   * те же коды/статусы/сообщения/details, что у backend.
   */
  async upload(tenantSlug: string, file: File, category: FileCategory): Promise<FileRecord> {
    await simulateLatency(200);
    if (file.size > MAX_FILE_SIZE) {
      throw mockApiError('FILE_TOO_LARGE', 'Файл больше 5 МБ', 413);
    }
    if (!ACCEPTED_MIME.has(file.type)) {
      throw mockApiError('FILE_TYPE_INVALID', 'Допустимые форматы фото: JPEG, PNG, WebP', 415);
    }
    // Квота: сумма живых файлов тенанта + новый файл > лимит → 422
    // (backend проверяет это в tx после загрузки; mock — до записи реестра).
    const usedBytes = entries
      .filter((entry) => entry.tenantSlug === tenantSlug)
      .reduce((sum, entry) => sum + entry.sizeBytes, 0);
    if (usedBytes + file.size > DEFAULT_STORAGE_QUOTA_BYTES) {
      throw mockApiError('STORAGE_QUOTA_EXCEEDED', 'Превышен лимит хранилища тенанта', 422, {
        usedBytes,
        maxBytes: DEFAULT_STORAGE_QUOTA_BYTES,
        attemptedBytes: file.size,
      });
    }
    const url = await readFileAsDataUrl(file);
    const entry: MockFileEntry = {
      id: safeUUID(),
      tenantSlug,
      category,
      url,
      contentType: file.type,
      sizeBytes: file.size,
      originalName: file.name,
      createdAt: new Date().toISOString(),
    };
    entries.push(entry);
    persist();
    return toRecord(entry);
  },

  /** Soft-delete: запись убирается из реестра — parity DELETE /tenant/files/:id. */
  async remove(tenantSlug: string, id: string): Promise<{ deleted: boolean }> {
    await simulateLatency();
    const index = entries.findIndex((entry) => entry.id === id && entry.tenantSlug === tenantSlug);
    if (index < 0) {
      throw new MockNotFoundError(`file:${id}`);
    }
    entries.splice(index, 1);
    persist();
    return { deleted: true };
  },

  /**
   * Резолв imageId → URL живого файла (parity resolveUrlInTx backend для
   * productPayload.imageId). Внутренний хелпер mock-меню, не HTTP-контракт:
   * нет/чужой → 422 VALIDATION_ERROR с details.imageId.
   */
  async resolveUrl(tenantSlug: string, imageId: string): Promise<string> {
    await simulateLatency(30);
    const entry = entries.find((item) => item.id === imageId && item.tenantSlug === tenantSlug);
    if (!entry) {
      throw mockApiError('VALIDATION_ERROR', 'Файл не найден или удалён', 422, { imageId });
    }
    return entry.url;
  },
};
