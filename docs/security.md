# Безопасность фронтенда ( Shawarma Platform )

Документ фиксирует текущую модель угроз сессии. Миграция на httpOnly
refresh-cookie выполнена (S3) — refresh-токен в real-режиме недоступен JS.

## Текущее хранение сессии

| Cookie | Содержимое | maxAge |
| --- | --- | --- |
| `sp_session` | `accessToken` + `expiresAt` | 15 минут (TTL access-токена) |
| `sp_refresh` | `user` (+ `refreshToken` **только в mock-режиме**) | 7 дней |
| `sp_tenant_slug` | tenant-slug для `X-Tenant-Slug` | сессия браузера |
| `refresh_token` (backend) | refresh-токен, **httpOnly** | 7 дней (`REFRESH_TTL_DAYS`) |

Опции клиентских cookie: `sameSite: 'lax'`, `path: '/'`, `secure: true` только в
production (`import.meta.env.PROD`) — в dev по http secure-флаг ломает сессию.

Разделение тел cookie сделано осознанно: `sp_session` истечает через 15 минут,
и если держать `user` в нём, пользователь после истечения access-токена
«рассыпается» (роль/профиль пропадают до следующего refresh). `user` живёт в
`sp_refresh` (7 дней): `readSessionCookie()` по нему отдаёт сессию даже с
пустым `accessToken`, а `withRefresh`/realtime делают проактивный refresh до
первого запроса/сокета — истечение access прозрачно для пользователя.

## Refresh-cookie httpOnly (S3, закрыто)

- Backend (S3) выдаёт refresh-токен **только** через `Set-Cookie:
  refresh_token=...; HttpOnly; SameSite=Lax; Path=/; Secure в production` и НЕ
  возвращает его в JSON-теле — `document.cookie` и XSS-скрипт токен не читают.
- Все запросы к API уходят с `credentials: 'include'` (`rawRequest` в
  `http.ts`, refresh в `interceptors.ts`) — браузер прикладывает cookie сам.
- Refresh на клиенте: `POST /auth/refresh` **без тела** — backend берёт токен
  из cookie; ответ `{accessToken, expiresIn}` + новая cookie (ротация семьи;
  **T14.8**: `expiresIn` — срок жизни access-токена в секундах, дефолт backend
  900; `expiresAt` строится из него, фолбэк `DEFAULT_ACCESS_TTL_SECONDS=900`
  для старых бэков).
- Logout: `POST /auth/logout` без тела — backend гасит refresh-семью и cookie.
- `AuthSession.refreshToken` — опционально: присутствует **только в mock-режиме**
  (мок-реестр ротации в sessionStorage — demo-данные, не граница безопасности).
  Гейт refresh — наличие сессии (`user` в `sp_refresh`), а не JS-токена
  (`withRefresh`, `realtime.open`, `handleAuthFailure`).
- Мок-слой зеркала не требует: mock-режим работает автономно (e2e офлайн).

## Модель угроз

1. **XSS → угон refresh-семейства.** Закрыто (S3): в real-режиме refresh-токен
   живёт в httpOnly-cookie backend и в JS-код не попадает; украсть его скриптом
   невозможно. Остаточные риски и меры:
    - access-токен всё ещё виден JS (`sp_session`) — окно злоупотребления 15 мин;
    - refresh гасится backend'ом при смене пароля (password-reset revoke'ит
      refresh-сессии) и при logout; reuse-детект (`TOKEN_REUSED`) аннулирует
      всю семью;
    - `SameSite=Lax` на backend-cookie ограничивает CSRF-отправку с чужих сайтов;
    - токены нигде не логируются (проверено: `console.*` не печатает токены).
2. **CSRF на `/auth/refresh`/`/auth/logout`.** Закрыто в глубину (S3-доводка):
   backend-CSRF-guard требует на этих эндпоинтах кастомный заголовок
   `X-Requested-With` и сверяет присланный `Origin` с CORS-whitelist (403 иначе);
   `SameSite=Lax` на backend-cookie отсекает cross-site POST на уровне браузера.
   Фронтенд ставит `X-Requested-With` на все API-запросы (`rawRequest`) и на
   refresh (`doRefresh`) — mock-режим не затронут (не ходит в real HTTP).
3. **Инъекция в заголовок `X-Tenant-Slug`.**Slug проходит `isValidTenantSlug`
   (2..63, `[a-z0-9-]`) и в резолвере, и перед установкой заголовка в `http.ts`.
4. **Перечисление аккаунтов.** Закрыто (S4, backend): `POST /auth/password-request`
   возвращает нейтральный 201 с одинаковым сообщением для всех исходов (аккаунт
   найден/не найден/без почты), email не раскрывается. Mock-режим сознательно
   сохраняет демо-поведение (токен в ответе, ошибка «аккаунт не найден») — мок не
   граница безопасности; e2e живут в mock.
5. **Stored XSS через рекламные креативы.** Закрыто в глубину (S7): backend-DTO
   (`creativeCreateSchema`) пропускает только `http:`/`https:` для `imageUrl`/`ctaUrl`
   (`javascript:`/`data:` → 422); frontend рендерит `targetUrl` креативов через
   `safeExternalUrl()` (`app/utils/safe-url.ts`) — внутренние relative-маршруты
   и http/https, остальное (javascript:/data:/protocol-relative) ссылку не рендерит;
   `rel="noopener noreferrer"` на ссылках `target="_blank"`.
6. **Демо-данные в production.** Закрыто (S10): в production-сборке mock-режим
   принудительно выключен (`isMockMode` → false при `import.meta.env.PROD`,
   предупреждение в консоли при попытке включить) — демо-контент не может
   маскировать реальные ошибки API в проде. Dev/e2e-поведение не изменилось.
   Доказано юнит `mock-mode.spec.ts` (shouldEnableMocks + prod-гейт + warn).
7. **Open redirect через `?redirect=`.** Закрыто (S16): все формы входа/регистрации
   пропускают query через `safeRedirectTarget()` — только внутренние пути.
   Гостевой токен заказа в localStorage — остаточный риск задокументирован
   (ниже, секция S16); scope ограничен одним заказом.

## Open-redirect, пароль входа, гостевой токен (S16)

- **Open redirect закрыт**: `safeRedirectTarget()` (`app/utils/auth-redirect.ts`)
  принимает из `?redirect=` только внутренние пути — строка начинается с `/`, и
  второй символ НЕ `/` (protocol-relative `//evil.com` запрещён); внешние URL,
  `javascript:` и не-строки → fallback (`redirectOnSuccess` формы). Применено во
  всех четырёх формах: LoginForm, CustomerLoginForm, CustomerRegisterForm,
  OtpLoginForm. Доказано юнит `auth-redirect.spec.ts` (+4 кейса).
- **Пароль входа — минимум 8** (LoginForm было 4): паритет с политикой создания
  паролей (backend register/reset/change/set — zod min 8). Backend-login мягче
  (min 1) — намеренно: легаси-аккаунты; но все пароли создаются политикой min 8,
  коротких не существует. Mock-login зеркалирует минимум (≥8); UI-тексты,
  README и rbac.md обновлены. CustomerLoginForm UI-минимума не добавлял (было
  «непустой») — короткий пароль теперь отсекается mock/backend-сообщением формы.
- **Гостевой токен заказа в localStorage (остаточный риск, осознанно)**:
  `customerAccessToken` сохраняется в `localStorage` (`sp_order_token_<orderId>`,
  `app/services/api/endpoints/orders.ts`) для гостевого трекинга и
  realtime-handshake — XSS-скрипт может его прочесть. Scope ограничен: токен
  открывает один заказ (просмотр/отмена/статус), не сессию и не чужие заказы;
  backend сверяет токены constant-time (S15). Миграция в httpOnly-cookie не
  выполнена — требует изменения backend-контракта трекинга, вне объёма S16;
  задокументировано как остаточный риск.

## CSP и security-заголовки в production (S10, реализовано)

Заголовки ставятся через `routeRules` в `nuxt.config.ts` — **только в
production-сборке** (`nuxt build` → `nuxt preview`/node-server; в dev заголовки
сознательно отсутствуют: HMR/инлайн-скрипты Nuxt ломают строгую CSP).

- **CSP**: `default-src 'self'; script-src 'self' 'unsafe-inline';
  style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: +
  https://api.iconify.design + https://*.tile.openstreetmap.org +
  https://storage.yandexcloud.net; font-src 'self'
  data:; connect-src 'self' + https://api.iconify.design + API-origin;
  frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`.
  API-origin запечена на этапе build из `NUXT_PUBLIC_API_BASE_URL` (если задан
  абсолютный URL — в connect-src добавляются его http/ws-origin'ы; если пуст —
  same-origin). `storage.yandexcloud.net` в img-src — публичные URL файлов
  backend при `STORAGE_PROVIDER=yandex_cloud` (логотипы/фото меню; endpoint —
  дефолт env-схемы backend `YANDEX_CLOUD_ENDPOINT`). Чужие внешние скрипты
  блокируются; `'unsafe-inline'` для script —
  вынужденная компромиссная мера: Nuxt SSR всегда рендерит инлайн
  `window.__NUXT__.config` (контент зависит от runtime-config → hash нестабилен)
  и FOUC-скрипт темы. Строгая CSP с nonce (nitro-плагин/nuxt-security) —
  отдельная задача-фоллоуап.

> **Деплой-предупреждение (проверено визуальным аудитом, янв 2027).** Origin API
> для `connect-src` **запекается в CSP на этапе `nuxt build`** из
> `NUXT_PUBLIC_API_BASE_URL` (см. `apiCspOrigins()` в `nuxt.config.ts`).
> Runtime-переменная окружения при `node .output/server/index.mjs` меняет целевой
> API-клиента (`runtimeConfig.public`), но **не пересобирает заголовок CSP**:
> если сборка сделана с `http://localhost:4000`, а рантайм указывает на
> `http://localhost:4100`, браузер заблокирует и REST (`Failed to fetch`),
> и socket.io (`Websocket connection ... violates CSP`). Поэтому:
> - на проде рекомендуется **same-origin** `/api` + reverse-proxy (тогда origin
>   в CSP не добавляется, проблема отсутствует);
> - для раздельных web/API-доменов задавайте `NUXT_PUBLIC_API_BASE_URL` **при
>   сборке** (build-arg/CI env), а не только при запуске;
> - после смены API-origin нужна пересборка образа/артефакта.
> Проверка заголовков — `tests/e2e-headers/security-headers.spec.ts`
> (`npm run test:e2e:preview`).
- **Вспомогательные заголовки**: `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY` (+ `frame-ancestors 'none'`),
  `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy: geolocation=(self)` (курьер-PWA), camera/microphone/
  payment/usb — запрещены.
- HSTS ставится на реверс-прокси (вне объёма nuxt.config).
- Доказано: `tests/e2e-headers/security-headers.spec.ts` (preview-сейт,
  `npm run test:e2e:preview`): заголовки присутствуют + страница рендерится без
  CSP-нарушений в консоли.