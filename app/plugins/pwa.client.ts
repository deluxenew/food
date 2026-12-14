/**
 * PWA-плагин: проверка поддержки service worker / push.
 * Регистрация и кэширование настраиваются через @vite-pwa/nuxt (nuxt.config.ts).
 * ВАЖНО: не providing собственный ключ — $pwa уже предоставляет
 * клиентский плагин @vite-pwa/nuxt, дубль ключа роняет hydration.
 * Push-разрешение — placeholder (реальный push появится с backend).
 */

import { logger } from '../utils/logger';

export default defineNuxtPlugin(() => {
  if (import.meta.server) return;

  const swSupported = 'serviceWorker' in navigator;

  if (!swSupported) {
    logger.warn('[pwa] service workers не поддерживаются этим браузером');
  }
});