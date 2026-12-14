# Audit baseline — Round 3

Дата: 2026-12-14. HEAD до правок: `bf1e023` (docs(round2): итоговый отчёт N1–N10).
Node v24.14.0 (nvm), зависимости — established `node_modules` (lockfile не менялся,
`npm ci` не потребовался: репозиторий ставился на том же lockfile в раунде 2).

## Состояние до правок раунда 3 — всё зелёное

| Проверка | Результат |
|---|---|
| `npm run lint` | ✅ 0 ошибок, 0 warnings |
| `npm run typecheck` (vue-tsc, TS strict) | ✅ 0 ошибок |
| `npm test` (Vitest unit) | ✅ **269/269** (41 файл) |
| `npx playwright test` (e2e, mock) | ✅ **43/43** (19 spec, 20.9s) |

Красного до правок нет — отдельный baseline-коммит «красного» не требуется;
этот файл фиксирует точку отсчёта раунда 3 (коммит `bf1e023`).

## Замечания по прогону

- e2e гонялись против dev-сервера mock-режима на `http://127.0.0.1:3100`
  (`NUXT_PUBLIC_ENABLE_MOCKS=true`, `NUXT_PUBLIC_DEFAULT_TENANT_SLUG=demo-shaurma`)
  через `E2E_BASE_URL` + `reuseExistingServer` — штатный путь раунда 2.
  Дефолтный `webServer` (`npm run dev`, порт 3000) в этой среде не поднялся за
  отведённые 180s (dev-сервер на 3000 не отвечал) — воспроизводимо локальным
  сервером на 3100; в CI работает webServer-путь (`.github/workflows/ci.yml`).
- Известные шум-вари в логах dev-сервера (не дефекты): NUXT_E7006 cookie
  `sp_tenant_slug` (перезапись при SSR-резолве), RBAC-403 в логах — ожидаемая
  активность e2e-кейсов.

## План раунда 3

R3-1 (http retry-конфиг) → R3-2 (server-driven пагинация заказов) → R3-3
(TenantQuickSwitch: URL query) → R3-4 (client/orders: смена тенанта) → R3-5
(README manager) → R3-6 («0 deferred» в round-1 отчёте). Полный e2e после
R3-2/R3-3/R3-4 и в конце; после каждого пункта — lint + typecheck + unit.
Итог: `docs/audit-fixes-round3.md`.