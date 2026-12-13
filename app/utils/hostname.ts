/**
 * Текущий hostname (SSR + client). Единая реализация для tenant-резолва
 * (middleware и useTenant) — дубликат вычищен (P2-6).
 */
export function currentHostname(): string {
  if (import.meta.server) {
    const headers = useRequestHeaders(['host', 'x-forwarded-host']);
    const host = headers['host'] ?? headers['x-forwarded-host'] ?? 'localhost';
    return String(host).split(',')[0]?.trim() || 'localhost';
  }
  return window.location.hostname;
}
