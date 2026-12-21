import { beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * F3: текст ошибки геолокации курьера — код GeolocationPositionError
 * маппится в понятное сообщение (отказ/недоступность/таймаут), иначе message.
 */
vi.mock('../../../app/services/api/endpoints/courier', () => ({ courierApi: {} }));
vi.mock('../../../app/stores/realtime', () => ({ useRealtimeStore: () => ({}) }));
vi.mock('../../../app/services/mock/mockMode', () => ({ isMockMode: () => false }));

let geoErrorText: typeof import('../../../app/composables/domain/delivery/useCourierLocation').courierGeoErrorText;

beforeAll(async () => {
  geoErrorText = (await import('../../../app/composables/domain/delivery/useCourierLocation')).courierGeoErrorText;
});

function positionError(code: number, message: string): unknown {
  return { code, message, NAME: 'GeolocationPositionError' };
}

describe('courierGeoErrorText (F3)', () => {
  it('PERMISSION_DENIED (code 1) → «Геолокация запрещена…»', () => {
    expect(geoErrorText(positionError(1, 'User denied Geolocation'))).toContain('Геолокация запрещена');
  });

  it('POSITION_UNAVAILABLE (code 2) → «Позиция сейчас недоступна…»', () => {
    expect(geoErrorText(positionError(2, 'Position unavailable'))).toContain('Позиция сейчас недоступна');
  });

  it('TIMEOUT (code 3) → «Не удалось получить позицию вовремя…»', () => {
    expect(geoErrorText(positionError(3, 'Timeout'))).toBe('Не удалось получить позицию вовремя — попробуйте ещё раз');
  });

  it('обычная ошибка → её message; неизвестное → общий текст', () => {
    expect(geoErrorText(new Error('Сеть недоступна'))).toBe('Сеть недоступна');
    expect(geoErrorText('строка')).toBe('Не удалось получить геопозицию');
    expect(geoErrorText(null)).toBe('Не удалось получить геопозицию');
  });
});