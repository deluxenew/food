/**
 * Mock-геоподсказки (GET /geo/autocomplete): детерминированный демо-справочник
 * без внешних сетей — e2e живут в mock офлайн. Parитет контракта: q<2 → [],
 * сбой/нет совпадений → [].
 */
import { simulateLatency } from '../mockMode';
import type { GeoSuggestion } from '../../../types/domains/geo';

const DEMO_SUGGESTIONS: readonly GeoSuggestion[] = [
  { label: 'Москва, Красная площадь, 1', lat: 55.7539, lon: 37.6211 },
  { label: 'Москва, Тверская улица, 1', lat: 55.7645, lon: 37.6102 },
  { label: 'Москва, Тверская улица, 5', lat: 55.7628, lon: 37.6109 },
  { label: 'Москва, Арбат, 10', lat: 55.752, lon: 37.5877 },
  { label: 'Москва, ул. Ленина, 1', lat: 55.7558, lon: 37.6176 },
];

export const geoRepository = {
  async suggest(query: string, limit = 5): Promise<GeoSuggestion[]> {
    await simulateLatency(80);
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return DEMO_SUGGESTIONS.filter((item) => item.label.toLowerCase().includes(q))
      .slice(0, Math.max(1, limit))
      .map((item) => ({ ...item }));
  },
};