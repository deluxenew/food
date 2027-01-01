/**
 * Geo API: публичные геоподсказки адреса (GET /geo/autocomplete).
 *
 * Real: без tenant-контекста и авторизации (backend geo.controller @Public);
 * q<2 → []; сбой Photon → [] (backend не отдаёт ошибку витрине).
 *
 * Mock: geoRepository — детерминированный демо-справочник без внешних сетей.
 */

import { apiFetch } from '../http';
import type { BackendGeoSuggestion } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { geoRepository } from '../../mock/repositories/geoRepository';
import type { GeoSuggestion } from '../../../types/domains/geo';

/** Минимальная длина запроса — паритет backend (короткий q → пустой ответ). */
const MIN_QUERY_LENGTH = 2;

function toSuggestion(row: BackendGeoSuggestion): GeoSuggestion | null {
  if (typeof row?.label !== 'string' || !row.label) return null;
  const lat = Number(row.lat);
  const lon = Number(row.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { label: row.label, lat, lon };
}

export const geoApi = {
  /** Подсказки адреса; некорректные записи пропускаются (паритет backend). */
  async autocomplete(query: string, limit = 5): Promise<GeoSuggestion[]> {
    const q = query.trim();
    if (q.length < MIN_QUERY_LENGTH) return [];
    if (isMockMode()) return geoRepository.suggest(q, limit);
    const rows = await apiFetch<BackendGeoSuggestion[]>('/geo/autocomplete', {
      query: { q, limit },
    });
    return rows
      .map(toSuggestion)
      .filter((item): item is GeoSuggestion => item !== null);
  },
};