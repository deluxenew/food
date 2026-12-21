/** F-SA8: шаблоны уведомлений платформы (B-SA4′) — список и мутации. */

import { usePlatformStore } from '../../../stores/domain/platform';
import type {
  NotificationTemplateCreateRequest,
  NotificationTemplateRow,
  NotificationTemplateUpdateRequest,
} from '../../../types/domains/platform';

export function usePlatformTemplates() {
  const store = usePlatformStore();

  async function load(): Promise<NotificationTemplateRow[]> {
    await store.loadTemplates();
    return store.templates;
  }

  /** Создание шаблона (POST); null — ошибка (store.error). */
  async function create(request: NotificationTemplateCreateRequest): Promise<NotificationTemplateRow | null> {
    return store.createTemplate(request);
  }

  /** Частичное обновление (PATCH; смена slug — 409 при занятости); null — ошибка. */
  async function update(id: string, patch: NotificationTemplateUpdateRequest): Promise<NotificationTemplateRow | null> {
    return store.updateTemplate(id, patch);
  }

  /** Удаление шаблона (DELETE); false — ошибка (store.error). */
  async function remove(id: string): Promise<boolean> {
    return store.deleteTemplate(id);
  }

  return {
    templates: computed(() => store.templates),
    loading: computed(() => store.loading),
    error: computed(() => store.error),
    load,
    create,
    update,
    remove,
  };
}