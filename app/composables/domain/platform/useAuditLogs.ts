/** Аудит-логи платформенной зоны. */

import { usePlatformStore } from '../../../stores/domain/platform';

export function useAuditLogs() {
  const store = usePlatformStore();

  async function load() {
    await store.loadAuditLogs();
    return store.auditLogs;
  }

  return {
    logs: computed(() => store.auditLogs),
    loading: computed(() => store.loading),
    load,
  };
}