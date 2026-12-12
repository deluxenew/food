import tailwindcss from '@tailwindcss/vite';

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },

  modules: ['@pinia/nuxt', '@nuxt/eslint', '@vite-pwa/nuxt'],

  css: [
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
      navigateFallback: '/',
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
        {
          // Кэширование статичных данных меню (требование PWA-ready).
          urlPattern: /\/api\/(?:.*\/)?menu\/.*/,
          handler: 'StaleWhileRevalidate',
          options: {
            cacheName: 'menu-api',
            expiration: { maxAgeSeconds: 24 * 60 * 60 },
          },
        },
      ],
    },
    devOptions: {
      enabled: false,
    },
  },
});