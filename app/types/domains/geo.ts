/** Геоподсказки адреса (GET /geo/autocomplete — Photon/Nominatim). */
export interface GeoSuggestion {
  /** Полная подпись адреса («Москва, Тверская улица, 1»). */
  label: string;
  lat: number;
  lon: number;
}