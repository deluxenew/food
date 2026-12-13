/**
 * safeUUID: crypto.randomUUID при доступности, иначе надёжный fallback
 * (старые браузеры, отдельные SSR-контексты без crypto).
 */
export function safeUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}