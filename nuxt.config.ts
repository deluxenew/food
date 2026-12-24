import tailwindcss from '@tailwindcss/vite';

/**
 * S10: security-заголовки ТОЛЬКО в production-сборке (routeRules → nitro).
 * В dev заголовки не ставятся осознанно: HMR/inline-скрипты Nuxt ломают строгую CSP.
 * Origin'ы для CSP запечены на этапе build:
 *  - API — из NUXT_PUBLIC_API_BASE_URL (если абсолютный URL; иначе same-origin);
 *  - api.iconify.design — поиск иконок + превью SVG (IconPicker);
 *  - *.tile.openstreetmap.org — тайлы Leaflet (DeliveryMap);
 *  - storage.yandexcloud.net — публичные URL файлов backend при
 *    STORAGE_PROVIDER=yandex_cloud (логотипы/фото меню; endpoint — дефолт
 *    env-схемы backend YANDEX_CLOUD_ENDPOINT).
 */
function apiCspOrigins(): string[] {
  const base = process.env.NUXT_PUBLIC_API_BASE_URL ?? '';
  if (!base) return [];
  try {
    const url = new URL(base);
    const scheme = url.protocol === 'https:' ? 'https:' : 'http:';
    const ws = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return [`${scheme}//${url.host}`, `${ws}//${url.host}`];
  } catch {
    return [];
  }
}

function buildSecurityHeaders(): Record<string, string> {
  const apiOrigins = apiCspOrigins();
  const connectSrc = ["'self'", 'https://api.iconify.design', ...apiOrigins].join(' ');
  return {
    'Content-Security-Policy': [
      "default-src 'self'",
      // 'unsafe-inline' для script вынужден: Nuxt SSR всегда рендерит инлайн-скрипт
      // window.__NUXT__.config (контент зависит от runtime-config → hash не стабилен)
      // + FOUC-скрипт темы (app.vue). Строгая CSP с nonce — отдельная задача
      // (nitro-плагин/nuxt-security); здесь блокируем загрузку ЧУЖИХ скриптов.
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://api.iconify.design https://*.tile.openstreetmap.org https://storage.yandexcloud.net",
      "font-src 'self' data:",
      `connect-src ${connectSrc}`,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // Курьер-PWA использует геолокацию (свой origin); остальное — запрещено.
    'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()',
  };
}

const securityHeaders = process.env.NODE_ENV === 'production' ? buildSecurityHeaders() : null;

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },

  modules: ['@pinia/nuxt', '@nuxt/eslint', '@vite-pwa/nuxt'],

  css: [
    // R1.1d: стили Leaflet (BSD-2) — только разметка/иконки, без внешних запросов.
    'leaflet/dist/leaflet.css',
    // tokens.css импортируется внутри tailwind.css (для обработки @theme Tailwind-ом).
    '~/assets/styles/tailwind.css',
    '~/assets/styles/base.css',
    '~/assets/styles/animations.css',
    '~/assets/styles/tenant-theme.css',
  ],

  typescript: {
    strict: true,
    typeCheck: false,
  },

  runtimeConfig: {
    public: {
      apiBaseUrl: '',
      enableMocks: true,
      defaultTenantSlug: '',
      appName: 'Shawarma Platform',
      supportEmail: 'support@example.local',
    },
  },

  components: [
    {
      path: '~/components',
      pathPrefix: false,
    },
  ],

  vite: {
    plugins: [tailwindcss()],
  },

  // S10: security-заголовки на всех роутах — только production-сборка (см. выше).
  routeRules: securityHeaders ? { '/**': { headers: securityHeaders } } : {},

  app: {
    head: {
      htmlAttrs: { lang: 'ru' },
      title: 'Shawarma Platform',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: '#111827' },
        { name: 'description', content: 'Мульти-тенантная платформа для шаурмичных и точек общепита' },
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    },
  },

  pwa: {
    registerType: 'autoUpdate',
    injectRegister: 'auto',
    // Главный клиентский чанк вырос до ~2.1 MiB (> дефолтных 2 MiB workbox) —
    // без этого `nuxt build` (и CI) падал на precache. Опция верхнего уровня
    // VitePWAOptions (внутри generateSW/workbox она Omit'ится типами плагина).
    maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
    manifest: {
      name: 'Shawarma Platform',
      short_name: 'Shawarma',
      description: 'Мульти-тенантная платформа для шаурмичных и точек общепита',
      lang: 'ru',
      theme_color: '#111827',
      background_color: '#ffffff',
      display: 'standalone',
      start_url: '/',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    },
    generateSW: {
      // navigateFallback убран осознанно: приложение SSR — сервер сам отдаёт
      // HTML на любую навигацию, а fallback '/' подменял им и /admin, и /platform.
      // Офлайн доступными остаются только закэшированные статические ресурсы.
      runtimeCaching: [
        {
          urlPattern: /\/_nuxt\/.*\.(?:js|css|svg|woff2)$/,
          handler: 'CacheFirst',
          options: {
            cacheName: 'nuxt-static',
            expiration: { maxAgeSeconds: 60 * 24 * 60 * 60 },
          },
        },
        {
          urlPattern: /\/(?:img|icons)\/.*\.(?:png|jpg|jpeg|svg|webp)$/,
          handler: 'CacheFirst',
          options: {
            cacheName: 'static-images',
            expiration: { maxAgeSeconds: 30 * 24 * 60 * 60 },
          },
        },
        // Кэширование menu-API убрано: тенант передаётся заголовком
        // X-Tenant-Slug, URL одинаковый → кэш по URL отдаёт бы меню чужого
        // тенанта. Real API живёт на другом origin и этим паттерном не матчился
        // бы вовсе. Безопасный вариант — injectManifest + кастомный SW
        // (cacheKeyWillBeUsed с tenant в ключе); отложен до отдельной задачи.
      ],
    },
    devOptions: {
      enabled: false,
    },
  },
});