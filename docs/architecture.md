# Архитектура

## Слои

```
app/
├── pages/            # маршруты (client / admin / platform зоны)
├── layouts/          # client, admin, platform, blank
├── components/
│   ├── ui/           # презентационные компоненты (без доменной логики)
│   ├── layout/       # каркасы зон (header, sidebar, footer)
│   └── domain/       # доменные компоненты (menu, orders, queue, ...)
├── composables/      #useX() обёртки + доменныеuseY()
├── stores/           # Pinia: tenant, auth, ui, cart + stores/domain/*
├── services/
│   ├── api/          # http.ts ($fetch), interceptors, endpoints/*
│   └── mock/         # mockMode + data/* + repositories/*
├── types/            # common + domains/*
├── utils/            # доменно-привязанные утилиты (money, tenant, permissions, ...)
├── middleware/       # tenant.global, auth.global, rbac
└── plugins/          # api.client, theme.client, pwa.client, error-handler
```

## Ключевые правила

1. **Единый интерфейс сервисов.** Каждый домен exposing `xxxApi` c одинаковым
   контрактом: внутри метод проверяет `isMockMode()` и отдаёт mock-репозиторий
   либо идёт в real API через `apiFetch`. Компоненты и stores не знают,
   mock это или real — переключение через `NUXT_PUBLIC_ENABLE_MOCKS`.
2. **Не смешивать поверхности.** Stores и composables привязаны к домену
   (`stores/domain/*`, `composables/domain/*`); клиентская, админ- и
   платформенная логика не перемешивается в одном сторе.
3. **Утилиты — по домену.** `utils/money.ts`, `utils/tenant.ts`,
   `utils/permissions.ts` и т.д.; нет одного «монолитного utils».
4. **Чистые функции тестируются.** Вся денежная арифметика в целых копейках
   (`MoneyCents`), cart-store — чистый Pinia без Nuxt-зависимостей.
5. **Псевдонимы импортов.** Relative imports повсюду; компоненты
   авто-импортируются плоско (`pathPrefix: false`).

## Поток данных

```
UI → composable → store → api endpoint → (mock repository | apiFetch → backend)
```

- SSR-friendly: mock-режим работает и на сервере, и в браузере.
- Сессия и tenant-slug живут в cookie (`sp_session`, `sp_tenant_slug`),
  `http.ts` подставляет `Authorization` и `X-Tenant-Slug`.