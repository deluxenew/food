# Audit fixes — итоговый отчёт (раунд 3)

Дата: 2026-12-14. Репозиторий: `frontend` (Shawarma Platform, Nuxt 4).
Ревизия раунда 2 выявила шесть остатков (R3-1…R3-6); все закрыты в этом раунде.
Порядок: baseline → R3-1 → … → R3-6; после каждого пункта — lint + typecheck +
unit, полный e2e после R3-2/R3-3/R3-4 и в конце. Точка отсчёта: `bf1e023`
(см. `docs/audit-baseline-round3.md`: lint 0, typecheck 0, unit 269/269, e2e 43/43).

## Таблица: ID → статус → коммит → тесты

| ID | Статус | Коммит | Тесты |
|---|---|---|---|
| R3-1 | fixed | `de273d3` — явная retry-политика в `http.ts`: GET/HEAD retry 1, retryStatusCodes [408,429,500,502,503,504], retryDelay 300; мутации retry 0; `HEAD` в HttpMethod | юнит http (8, +3); round2.md N8 скорректирован |
| R3-2 | fixed | `bb87417` — server-driven пагинация заказов: `orderRepository.listPage` (slice+meta), `ordersApi.listPage` (один запрос, нормализация meta), стор page/pageSize/meta + loadPage, admin/orders на meta.totalPages; `utils/pagination.ts` + юнит удалены (единственный потребитель — admin/orders); `ordersApi.list` сохранён для полных списков | юнит orders-pagination расширен (+7 → 10); e2e admin-menu-flow регрессия; api-contracts.md обновлён |
| R3-3 | fixed | `de52965` — TenantQuickSwitch переключает через URL (`navigateTo` c `?tenant=`); стор/cookie обновляет tenant.global middleware (loadBySlug); в компоненте прямого loadBySlug нет | e2e tenant-context (+2: switch пишет ?tenant= в URL, тенант переживает навигацию хедера) |
| R3-4 | fixed | `bb8aea6` — `/client/orders` (index): watch slug → reload списка; `/client/orders/[id]`: при смене тенанта редирект на список через `router.replace` (navigateTo в контексте выполняющейся middleware только возвращает цель без push; заказ принадлежит старому тенанту — чужие данные не показываем) | e2e tenant-context (+1: список 26→1 карточек; деталь ord-7 → редирект на список) |
| R3-5 | fixed | `68b3bbd` — README: демо-вход `manager@example.local` (tenant_manager) + mock-правило ролей; `docs/rbac.md` синхронизирован (правило было неполным: пропущен manager@) | — (docs) |
| R3-6 | fixed | `6d77d45` — round2-итог переформулирован: «0 deferred» снято как факт (обобщало объём раунда 2 на весь аудит); ссылки на этот отчёт в round-1 и round-2 | — (docs) |

Baseline-коммит: `a452e5c` (docs, фиксирует состояние до правок).

## Итог

**R3-1…R3-6 — все fixed, ничего не отложено.** Новые backend-требования не
появились; контракты (`app/services/api/backend-types.ts`) не менялись —
R3-2 только задокументировал опциональность `meta.totalPages` в
`docs/api-contracts.md` (frontend вычисляет из `total/pageSize`, если backend
поле не присылает).

Зависимости: ноль новых пакетов; lockfile не менялся.

## Финальная проверка (после R3-6)

| Проверка | Результат |
|---|---|
| `npm run lint` | ✅ 0 ошибок, 0 warnings |
| `npm run typecheck` (vue-tsc, TS strict) | ✅ 0 ошибок |
| `npx vitest run` | ✅ **270/270** (40 файл; baseline 269/269 — pagination-юнит удалён, orders-pagination расширен на +7) |
| `npx playwright test` (mock, dev-сервер :3100) | ✅ **45/45** (baseline 43/43 → +2 в R3-3, +1 в R3-4) |
| `npm run build` | ✅ Nitro build 2.63 MB, без ошибок |

Замечание по e2e: прогон против локального dev-сервера mock-режима
(`E2E_BASE_URL=http://127.0.0.1:3100`) — штатный путь раунда 2/3 (дефолтный
webServer-путь в этой среде не поднимается за 180s; в CI работает
`.github/workflows/ci.yml`).