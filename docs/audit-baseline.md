# Audit baseline — фиксация состояния до правок

Дата: 2026-12-13. Репозиторий: `frontend` (Shawarma Platform).

## Исходные прогоны (до правок по аудиту)

| Проверка | Результат до правок |
|---|---|
| `npm run lint` | ✅ зелёный (0 ошибок) |
| `npm run typecheck` | ✅ зелёный (0 ошибок) |
| `npm test` (Vitest) | ✅ зелёный, 49 тестов |
| `npm run test:e2e` (Playwright, mock) | ⚠️ см. ниже — красный по среде, не по коду |

### E2E: красный baseline — средовой, не кодовый

Первый прогон e2e дал 12 фейлов. Причина: на `:3000` уже висел **dev-сервер
real-режима** (`.env` с `NUXT_PUBLIC_ENABLE_MOCKS=false`, файл gitignored),
Playwright переиспользовал его вместо своего `webServer` с mock-env. После
убийства процесса прогон зелёный: **14/14**.

Вывод: код до правок не чинить — красный был средой. Отдельного кодового
коммита «baseline fix» не требуется.

Отдельное повреждение, найденное и исправленное кодовым коммитом:
`cba0899` — UTF-16 мусор в конце `README.md` (git считал файл бинарным).

## Коммиты P0-блока

| Пункт | Статус | Коммит |
|---|---|---|
| P0-1 | fixed | `b95ec1a` — per-tenant корзина + переключение при смене тенанта |
| P0-2 | fixed | `c2dd12f` — админ-зона не переопределяет тенант `?tenant=` для персонала |
| P0-3 | fixed | `edf201f` — невалидный tenant-slug не попадает в `X-Tenant-Slug` |
| P0-4 | fixed | `42b7291` — split cookie `sp_session` (15 мин) / `sp_refresh` (7 дней) + `docs/security.md` |
| P0-5 | fixed | `770edc3` — PWA без кэша menu-API и без `navigateFallback` + README «Офлайн-поведение» |
| P0-6 | fixed | `77a421d` — «Мои заказы» через локальный реестр + TODO в `docs/api-contracts.md` |

Примечания:
- P0-4: полный фикс (httpOnly refresh-cookie) требует backend/BFF — план
  зафиксирован в `docs/security.md`, frontend-часть снижающая риск — сделана.
- P0-5: вариант «injectManifest + кастомный SW с tenant-ключом» отложен как
  отдельная задача (в nuxt.config.ts и README зафиксировано).
- P0-6: backend `GET /orders/my` отсутствует — запись в TODO
  `docs/api-contracts.md`.

## Проверка e2e после блока P0

`NUXT_PUBLIC_ENABLE_MOCKS=true`, чистый порт :3000 — **16/16 passed**
(14 существующих + `tests/e2e/tenant-switch.spec.ts` ×2). Длительность ~13s.