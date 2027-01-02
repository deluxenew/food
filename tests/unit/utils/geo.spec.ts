import { describe, expect, it } from 'vitest';
import { parseGeoPolygon, polygonBounds } from '../../../app/utils/geo';

/**
 * K1: разбор GeoJSON-полигонов (backend отдаёт jsonb как unknown; строго
 * type='Polygon' + внешнее кольцо из пар [lon, lat] — числа).
 */

const SQUARE = {
  type: 'Polygon',
  coordinates: [[[37.5, 55.7], [37.62, 55.7], [37.62, 55.78], [37.5, 55.78], [37.5, 55.7]]],
};

describe('parseGeoPolygon', () => {
  it('валидный полигон проходит и возвращается как есть', () => {
    expect(parseGeoPolygon(SQUARE)).toEqual(SQUARE);
  });

  it('null/не-объект/другой type → null', () => {
    expect(parseGeoPolygon(null)).toBeNull();
    expect(parseGeoPolygon(undefined)).toBeNull();
    expect(parseGeoPolygon('Polygon')).toBeNull();
    expect(parseGeoPolygon({ type: 'Point', coordinates: [37.5, 55.7] })).toBeNull();
  });

  it('пустое/короткое кольцо или не-числа → null', () => {
    expect(parseGeoPolygon({ type: 'Polygon', coordinates: [] })).toBeNull();
    expect(parseGeoPolygon({ type: 'Polygon', coordinates: [[]] })).toBeNull();
    expect(parseGeoPolygon({ type: 'Polygon', coordinates: [[[37.5, 55.7], [37.62, 55.7]]] })).toBeNull();
    expect(parseGeoPolygon({ type: 'Polygon', coordinates: [[['a', 'b'], [1, 2], [3, 4]]] })).toBeNull();
    expect(parseGeoPolygon({ type: 'Polygon', coordinates: [[[37.5, 'x'], [1, 2], [3, 4]]] })).toBeNull();
    expect(parseGeoPolygon({ type: 'Polygon', coordinates: [[[NaN, 55.7], [1, 2], [3, 4]]] })).toBeNull();
  });

  it('кольцо из 3 вершин допустимо (треугольник)', () => {
    const triangle = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [0, 1], [0, 0]]] };
    expect(parseGeoPolygon(triangle)).toEqual(triangle);
  });
});

describe('polygonBounds', () => {
  it('границы по внешнему кольцу', () => {
    expect(polygonBounds(SQUARE)).toEqual({ lonMin: 37.5, lonMax: 37.62, latMin: 55.7, latMax: 55.78 });
  });
});