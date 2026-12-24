import { describe, expect, it, vi } from 'vitest';
import { isUnauthorized, refreshAccessToken, toApiError } from '../../../app/services/api/interceptors';

vi.mock('../../../app/services/api/cookies', () => ({
  readSessionCookie: () => null,
  writeSessionCookie: vi.fn(),
}));

/**
 * P3-6: интерсепторы — распознавание 401 и нормализация ошибок backend.
 * refreshAccessToken в node-окружении (import.meta.client отсутствует)
 * запрещён — возвращает null детерминированно.
 */

describe('isUnauthorized', () => {
  it('401 в любом из мест ошибки', () => {
    expect(isUnauthorized({ statusCode: 401 })).toBe(true);
    expect(isUnauthorized({ status: 401 })).toBe(true);
    expect(isUnauthorized({ response: { status: 401 } })).toBe(true);
  });

  it('403 и прочие коды — не unauthorized', () => {
    expect(isUnauthorized({ status: 403 })).toBe(false);
    expect(isUnauthorized({ statusCode: 500 })).toBe(false);
  });

  it('не-объекты — false', () => {
    expect(isUnauthorized('oops')).toBe(false);
    expect(isUnauthorized(null)).toBe(false);
  });
});

describe('toApiError', () => {
  it('конверт backend {error:{code,message,details}}', () => {
    const error = toApiError({
      status: 422,
      data: { error: { code: 'VALIDATION', message: 'Невалидно', details: { field: 'phone' } } },
    });
    expect(error).toMatchObject({ code: 'VALIDATION', message: 'Невалидно', status: 422 });
    expect(error.details).toEqual({ field: 'phone' });
  });

  it('плоские data.code/message без конверта', () => {
    const error = toApiError({ status: 400, data: { code: 'BAD', message: 'Плохо' } });
    expect(error.code).toBe('BAD');
    expect(error.message).toBe('Плохо');
  });

  it('без статуса — HTTP_<status> и фолбэк UNKNOWN_ERROR', () => {
    expect(toApiError({ status: 500 }).code).toBe('HTTP_500');
    expect(toApiError({}).code).toBe('UNKNOWN_ERROR');
  });

  it('message: message ошибки как последний фолбэк', () => {
    expect(toApiError({ message: 'Сеть упала' }).message).toBe('Сеть упала');
    expect(toApiError({}).message).toBe('Неизвестная ошибка');
  });

  it('не-объект → UNKNOWN_ERROR со строкой', () => {
    const error = toApiError('timeout');
    expect(error.code).toBe('UNKNOWN_ERROR');
    expect(error.message).toBe('timeout');
  });

  it('возвращает Error-экземпляр — сторы получают читаемое сообщение', () => {
    const error = toApiError({
      status: 403,
      data: { error: { code: 'FORBIDDEN', message: 'Роль STAFF не имеет доступа' } },
    });
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('Роль STAFF не имеет доступа');
    expect(error.code).toBe('FORBIDDEN');
    expect(error.status).toBe(403);
  });
});

describe('refreshAccessToken', () => {
  it('вне client-контекста refresh запрещён — null', async () => {
    await expect(refreshAccessToken('token-1234567890abcdef')).resolves.toBeNull();
  });

  it('повторный вызов не падает и тоже даёт null (in-flight сбрасывается)', async () => {
    const first = refreshAccessToken('r1');
    const second = refreshAccessToken('r2');
    expect(await first).toBeNull();
    expect(await second).toBeNull();
  });
});