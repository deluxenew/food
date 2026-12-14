# Безопасность фронтенда ( Shawarma Platform )

Документ фиксирует текущую модель угроз сессии и план миграции на httpOnly refresh-cookie.

## Текущее хранение сессии

| Cookie | Содержимое | maxAge |
| --- | --- | --- |
| `sp_session` | `accessToken` + `expiresAt` | 15 минут (TTL access-токена) |
| `sp_refresh` | `refreshToken` + `user` | 7 дней |
| `sp_tenant_slug` | tenant-slug для `X-Tenant-Slug` | сессия браузера |

Опции: `sameSite: 'lax'`, `path: '/'`, `secure: true` только в production
(`import.meta.env.PROD`) — в dev по http secure-флаг ломает сессию.

Разделение тел cookie сделано осознанно: `sp_session` истечает через 15 минут,
и если держать `user` в нём, пользователь после истечения access-токена
«рассыпается» (роль/профиль пропадают до следующего refresh). `user` живёт в
`sp_refresh` (7 дней): `readSessionCookie()` по нему отдаёт сессию даже с
пустым `accessToken`, а `withRefresh`/realtime делают проактивный refresh до
первого запроса/сокета — истечение access прозрачно для пользователя.

## Модель угроз

1. **XSS → угон refresh-семейства.** Cookie НЕ httpOnly (SSR/Nuxt читает их на
   сервере, а refresh выполняется на клиенте), поэтому XSS-скрипт может прочитать
   `sp_refresh` и долго жить в сессии. Митигация на фронтенде уже сделана:
   - access-токен живёт 15 минут (короткое окно злоупотребления);
   - refresh гасится backend'ом при смене пароля (password-reset revoke'ит
     refresh-сессии) и при logout;
   - `sameSite: 'lax'` ограничивает CSRF-отправку с чужих сайтов;
   - токены нигде не логируются (проверено: `console.*` не печатает токены).
2. **Инъекция в заголовок `X-Tenant-Slug`.**Slug проходит `isValidTenantSlug`
   (2..63, `[a-z0-9-]`) и в резолвере, и перед установкой заголовка в `http.ts`.
3. **Перечисление аккаунтов.** `POST /auth/password-request` backend возвращает
   явные 404/422 — осознанный компромисс ради UX демо-режима (зафиксировано в
   backend e2e).

## План миграции на httpOnly refresh (задача backend/BFF)

1. Backend выдаёт refresh-токен только через `Set-Cookie: refresh_token=...;
   HttpOnly; Secure; SameSite=Strict; Path=/auth` — JS его не читает.
2. Frontend-запросы к `/auth/*` идут с `credentials: 'include'`; тело сессии
   (`sp_session`) хранит только accessToken+expiresAt, user — в `sp_refresh`.
3. Refresh на клиенте: `fetch('/auth/refresh', { credentials: 'include' })`
   без тела; backend берёт токен из cookie.
4. После миграции удалить cookie `sp_refresh` и её хелперы.

Требует изменений backend (отдельная задача) — на фронтенде готово место:
`readSessionCookie`/`writeSessionCookie` — единственная точка работы с cookies.

## CSP в production

Для production-развёртывания требуется заголовок Content-Security-Policy
(минимум: `default-src 'self'; connect-src <API-origin>; img-src 'self' data:;
script-src 'self'`). В dev-режиме Nuxt требует inline-скрипты, поэтому CSP
настраивается только на прод-сервере/прокси, а не в nuxt.config.
