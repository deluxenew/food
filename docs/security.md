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
  из cookie; ответ `{accessToken}` + новая cookie (ротация семьи).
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

## CSP в production

Для production-развёртывания требуется заголовок Content-Security-Policy
(минимум: `default-src 'self'; connect-src <API-origin>; img-src 'self' data:;
script-src 'self'`). В dev-режиме Nuxt требует inline-скрипты, поэтому CSP
настраивается только на прод-сервере/прокси, а не в nuxt.config.