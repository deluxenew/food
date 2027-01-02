/**
 * K1: гео-утилиты фронтенда (чистые, без Leaflet — тестовые и SSR-safe).
 */
import type { GeoPolygon } from '../types/common';

/**
 * Разбор произвольного GeoJSON-значения в Polygon (backend отдаёт `unknown`
 * из jsonb). Строгая форма: type='Polygon', непустое внешнее кольцо из пар
 * `[lon, lat]` (числа). Любое несоответствие → null (зона «не задана»).
 */
export function parseGeoPolygon(value: unknown): GeoPolygon | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as { type?: unknown; coordinates?: unknown };
  if (record.type !== 'Polygon' || !Array.isArray(record.coordinates)) return null;

  const rings = record.coordinates;
  const outer = rings[0];
  if (!Array.isArray(outer) || outer.length < 3) return null;

  for (const vertex of outer) {
    if (!Array.isArray(vertex) || vertex.length < 2) return null;
    const [lon, lat] = vertex;
    if (typeof lon !== 'number' || typeof lat !== 'number') return null;
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  }
  return { type: 'Polygon', coordinates: rings as number[][][] };
}

/** Границы полигона по внешнему кольцу (для проекции схематичной карты). */
export function polygonBounds(polygon: GeoPolygon): { lonMin: number; lonMax: number; latMin: number; latMax: number } | null {
  const ring = polygon.coordinates[0];
  if (!Array.isArray(ring) || ring.length === 0) return null;
  let lonMin = Infinity;
  let lonMax = -Infinity;
  let latMin = Infinity;
  let latMax = -Infinity;
  for (const vertex of ring) {
    const lon = vertex[0];
    const lat = vertex[1];
    if (typeof lon !== 'number' || typeof lat !== 'number') return null;
    lonMin = Math.min(lonMin, lon);
    lonMax = Math.max(lonMax, lon);
    latMin = Math.min(latMin, lat);
    latMax = Math.max(latMax, lat);
  }
  return { lonMin, lonMax, latMin, latMax };
}