/** F-SA6: глобальные настройки платформы (B-SA3) — список и мутации. */

import { usePlatformStore } from '../../../stores/domain/platform';
import type { PlatformSettingRow } from '../../../types/domains/platform';

export function usePlatformSettings() {
  const store = usePlatformStore();

  async function load(): Promise<PlatformSettingRow[]> {
    await store.loadSettings();
    return store.settings;
  }

  /** Upsert настройки (PATCH, валидация реестром backend); null — ошибка (store.error). */
  async function setValue(key: string, value: unknown): Promise<PlatformSettingRow | null> {
    return store.setSetting(key, value);
  }

  /** Удаление настройки (DELETE); false — ошибка (store.error). */
  async function remove(key: string): Promise<boolean> {
    return store.deleteSetting(key);
  }

  return {
    settings: computed(() => store.settings),
    loading: computed(() => store.loading),
    error: computed(() => store.error),
    load,
    setValue,
    remove,
  };
}