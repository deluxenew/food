/**
 * S7: safeExternalUrl — фильтр URL, рендерящихся в href.
 * Пропускает только внутренние relative-маршруты (`/path`, один слэш) и
 * абсолютные http/https-ссылки. javascript:/data:/vbscript: и
 * protocol-relative (`//host`, `/\host`) — stored XSS-векторы в href
 * (например, отравленный ctaUrl рекламного креатива) → null, ссылка
 * не рендерится.
 */
export function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    // Внутренний relative-маршрут. `//host` и `/\host` — внешние
    // (protocol-relative / бэкслэш-обход), не пропускаем.
    return trimmed.startsWith('//') || trimmed.startsWith('/\\') ? null : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? trimmed : null;
  } catch {
    return null;
  }
}