import { beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * F8: нормализация ответа navigator.permissions.query({name:'geolocation'}).
 * 'denied' → watch не стартуем; 'prompt' → старт с watchdog; иначе — как раньше.
 */
vi.mock('../../../app/services/api/endpoints/courier', () => ({ courierApi: {} }));
vi.mock('../../../app/stores/realtime', () => ({ useRealtimeStore: () => ({}) }));
vi.mock('../../../app/services/mock/mockMode', () => ({ isMockMode: () => false }));

let permissionState: typeof import('../../../app/composables/domain/delivery/useCourierLocation').geolocationPermissionState;

beforeAll(async () => {
  permissionState = (await import('../../../app/composables/domain/delivery/useCourierLocation')).geolocationPermissionState;
});

describe('geolocationPermissionState (F8)', () => {
  it('granted → granted (watch без watchdog)', () => {
    expect(permissionState({ state: 'granted' })).toBe('granted');
  });

  it('denied → denied (watch не стартуем, ошибка сразу)', () => {
    expect(permissionState({ state: 'denied' })).toBe('denied');
  });

  it('prompt → prompt (watch + watchdog ~15 с)', () => {
    expect(permissionState({ state: 'prompt' })).toBe('prompt');
  });

  it('мусор/отсутствие API → unsupported (поведение как раньше)', () => {
    expect(permissionState(undefined)).toBe('unsupported');
    expect(permissionState(null)).toBe('unsupported');
    expect(permissionState('string')).toBe('unsupported');
    expect(permissionState({ state: 'other' })).toBe('unsupported');
    expect(permissionState({})).toBe('unsupported');
  });
});