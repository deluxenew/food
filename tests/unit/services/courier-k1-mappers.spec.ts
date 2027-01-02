import { describe, expect, it } from 'vitest';
import {
  mapCourier,
  mapCourierApproval,
  mapCourierTransport,
  toCourierApproval,
} from '../../../app/services/api/mappers';
import type { BackendCourierRow } from '../../../app/services/api/backend-types';

/**
 * K1: мапперы допуска/транспорта и K1-поля курьера. Legacy-ряд (backend до
 * миграции 019) не несёт approval — по бэкфиллу курьер считается APPROVED.
 */

const baseRow: BackendCourierRow = {
  id: 'c1',
  name: 'Петр',
  phone: '+7',
  status: 'AVAILABLE',
  currentOrderId: null,
  ratingHundredths: null,
  ratingCount: 0,
  ratingOverrideHundredths: null,
};

describe('mapCourierApproval', () => {
  it('enum backend → домен', () => {
    expect(mapCourierApproval('PENDING')).toBe('pending');
    expect(mapCourierApproval('APPROVED')).toBe('approved');
    expect(mapCourierApproval('REJECTED')).toBe('rejected');
    expect(mapCourierApproval('BLOCKED')).toBe('blocked');
  });

  it('legacy-ряд без поля и неизвестное значение → approved (бэкфилл 019)', () => {
    expect(mapCourierApproval(undefined)).toBe('approved');
    expect(mapCourierApproval('???')).toBe('approved');
  });
});

describe('toCourierApproval', () => {
  it('домен → backend-enum для ?approval=', () => {
    expect(toCourierApproval('pending')).toBe('PENDING');
    expect(toCourierApproval('approved')).toBe('APPROVED');
    expect(toCourierApproval('rejected')).toBe('REJECTED');
    expect(toCourierApproval('blocked')).toBe('BLOCKED');
  });
});

describe('mapCourierTransport', () => {
  it('enum backend → домен; неизвестное/legacy → foot', () => {
    expect(mapCourierTransport('FOOT')).toBe('foot');
    expect(mapCourierTransport('BICYCLE')).toBe('bicycle');
    expect(mapCourierTransport('CAR')).toBe('car');
    expect(mapCourierTransport(undefined)).toBe('foot');
    expect(mapCourierTransport('???')).toBe('foot');
  });
});

describe('mapCourier K1-поля', () => {
  const square = {
    type: 'Polygon',
    coordinates: [[[37.5, 55.7], [37.62, 55.7], [37.62, 55.78], [37.5, 55.78], [37.5, 55.7]]],
  };

  it('полный K1-ряд: допуск, транспорт, готовность, зона, причины, даты', () => {
    const courier = mapCourier(
      {
        ...baseRow,
        approval: 'PENDING',
        transportType: 'BICYCLE',
        workReady: true,
        workZone: square,
        zoneUpdatedAt: '2026-12-01T10:00:00.000Z',
        blockedReason: 'причина',
        approvedAt: null,
      },
      'demo',
    );
    expect(courier).toMatchObject({
      approval: 'pending',
      transportType: 'bicycle',
      workReady: true,
      workZone: square,
      zoneUpdatedAt: '2026-12-01T10:00:00.000Z',
      blockedReason: 'причина',
      approvedAt: null,
    });
  });

  it('legacy-ряд: approved/foot, готовность false, зона null, причины null', () => {
    const courier = mapCourier(baseRow, 'demo');
    expect(courier).toMatchObject({
      approval: 'approved',
      transportType: 'foot',
      workReady: false,
      workZone: null,
      zoneUpdatedAt: null,
      blockedReason: null,
      approvedAt: null,
    });
  });

  it('битая геометрия зоны → workZone null (зона считается не заданной)', () => {
    const courier = mapCourier({ ...baseRow, workZone: { type: 'Point', coordinates: [37.5, 55.7] } }, 'demo');
    expect(courier.workZone).toBeNull();
  });
});