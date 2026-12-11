/**
 * PWA-плагин: проверка поддержки service worker / push.
 * Регистрация и кэширование настраиваются через @vite-pwa/nuxt (nuxt.config.ts).
 * Push-разрешение — placeholder (реальный push появится с backend).
 */

export default defineNuxtPlugin(() => {
  if (import.meta.server) return;

  const swSupported = 'serviceWorker' in navigator;
  const pushSupported = 'Notification' in window && 'serviceWorker' in navigator;

  if (!swSupported) {
     
    console.warn('[pwa] service workers не поддерживаются этим браузером');
  }

  return {
    provide: {
      pwa: {
        swSupported,
        pushSupported,
      },
    },
  };
});