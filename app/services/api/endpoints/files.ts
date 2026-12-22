/**
 * Files API: реестр хранилища тенанта (backend /tenant/files*).
 * Real-режим: конверт {data}; mock-режим: filesRepository (sessionStorage,
 * data URL) с паритетом валидации upload (413/415) и резолва imageId (422).
 *
 * RBAC backend: TENANT_OWNER/MANAGER (страница /admin/files закрыта rbac-миддлварей).
 */

import { apiFetch } from '../http';
import { mapFileRecord } from '../mappers';
import type { BackendFileRecord, BackendFileUsage } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { filesRepository } from '../../mock/repositories/filesRepository';
import type { FileCategory, FileRecord, FileUsage } from '../../../types/domains/files';

export const filesApi = {
  /** Список живых файлов (опциональный фильтр категории), новые первыми (backend ≤500). */
  async list(tenantSlug: string, category?: FileCategory): Promise<FileRecord[]> {
    if (isMockMode()) return filesRepository.list(tenantSlug, category);
    const rows = await apiFetch<BackendFileRecord[]>('/tenant/files', {
      tenantSlug,
      ...(category ? { query: { category } } : {}),
    });
    return rows.map(mapFileRecord);
  },

  /** Сводка хранилища: байты + число файлов (основа квоты тенанта, фаза 5). */
  async getUsage(tenantSlug: string): Promise<FileUsage> {
    if (isMockMode()) return filesRepository.getUsage(tenantSlug);
    const usage = await apiFetch<BackendFileUsage>('/tenant/files/usage', { tenantSlug });
    return { usedBytes: usage.usedBytes, fileCount: usage.fileCount };
  },

  /**
   * Загрузка: multipart-поле `file` (jpeg/png/webp ≤5 МБ, magic bytes на
   * backend) + query `category` → 201 запись реестра. Ошибки: 413
   * FILE_TOO_LARGE, 415 FILE_TYPE_INVALID, 422 (категория вне энума).
   */
  async upload(tenantSlug: string, file: File, category: FileCategory): Promise<FileRecord> {
    if (isMockMode()) return filesRepository.upload(tenantSlug, file, category);
    const form = new FormData();
    form.append('file', file);
    const row = await apiFetch<BackendFileRecord>('/tenant/files/upload', {
      tenantSlug,
      method: 'POST',
      body: form,
      query: { category },
    });
    return mapFileRecord(row);
  },

  /** Удаление (soft-delete + outbox file.deleted на backend) → { deleted }. */
  async remove(tenantSlug: string, id: string): Promise<{ deleted: boolean }> {
    if (isMockMode()) return filesRepository.remove(tenantSlug, id);
    return apiFetch<{ deleted: boolean }>(`/tenant/files/${encodeURIComponent(id)}`, {
      tenantSlug,
      method: 'DELETE',
    });
  },
};
