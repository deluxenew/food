<template>
  <section class="rounded-lg border border-line p-3" data-testid="delivery-map">
    <h2 class="text-sm font-semibold text-ink-1">{{ title }}</h2>

    <!-- Mock-режим: схематичная карта без внешних тайлов (e2e офлайн). -->
    <div
      v-if="isMockMode()"
      class="relative mt-2 h-36 overflow-hidden rounded-lg bg-brand-soft"
      data-testid="courier-location-map"
    >
      <div
        class="absolute inset-0 opacity-30"
        style="background-image: linear-gradient(#c9b9a8 1px, transparent 1px), linear-gradient(90deg, #c9b9a8 1px, transparent 1px); background-size: 24px 24px"
      ></div>
      <span
        v-if="location"
        class="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand shadow-md"
        :style="{ left: `${left}%`, top: `${top}%` }"
        data-testid="courier-location-marker"
        aria-label="Позиция курьера"
      ></span>
    </div>

    <!-- Real-режим: Leaflet + OSM с обязательной атрибуцией. -->
    <div v-else ref="mapEl" class="mt-2 h-64 overflow-hidden rounded-lg bg-brand-soft" data-testid="delivery-map-tiles"></div>

    <p v-if="location" class="mt-2 text-xs text-ink-3" data-testid="courier-location-coords">
      {{ location.lat.toFixed(5) }}, {{ location.lon.toFixed(5) }} · обновлено {{ updatedText }}
    </p>
    <p v-else class="mt-2 text-sm text-ink-3" data-testid="courier-location-empty">
      Курьер ещё не передал координаты.
    </p>
  </section>
</template>

<script setup lang="ts">
/**
 * R1.1d (Prompts 19): Leaflet+OSM карта с меткой курьера, lazy и SSR-safe.
 * В mock-режиме внешние тайлы не запрашиваются — схема с маркером.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { isMockMode } from '../../../services/mock/mockMode';
import type { CourierLocation } from '../../../types/domains/delivery';

const props = withDefaults(
  defineProps<{
    location: CourierLocation | null;
    title?: string;
    now?: Date;
  }>(),
  { title: 'Курьер на карте', now: undefined },
);

const mapEl = ref<HTMLElement | null>(null);
let map: import('leaflet').Map | null = null;
let marker: import('leaflet').Marker | null = null;

const BAR = { latMin: 55.7, latMax: 55.78, lonMin: 37.5, lonMax: 37.62 };
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const left = computed(() =>
  props.location ? clamp(((props.location.lon - BAR.lonMin) / (BAR.lonMax - BAR.lonMin)) * 100, 4, 96) : 50,
);
const top = computed(() =>
  props.location
    ? clamp((1 - (props.location.lat - BAR.latMin) / (BAR.latMax - BAR.latMin)) * 100, 4, 96)
    : 50,
);
const updatedText = computed(() => {
  if (!props.location) return '';
  const seconds = Math.max(0, Math.round(((props.now ?? new Date()).getTime() - Date.parse(props.location.recordedAt)) / 1000));
  return seconds < 60 ? `${seconds} с назад` : `${Math.round(seconds / 60)} мин назад`;
});

async function initLeaflet(): Promise<void> {
  if (!import.meta.client || isMockMode() || !mapEl.value || map) return;
  const L = await import('leaflet');
  map = L.map(mapEl.value, { scrollWheelZoom: false }).setView(
    props.location ? [props.location.lat, props.location.lon] : [55.75, 37.6],
    13,
  );
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map);
  if (props.location) {
    marker = L.marker([props.location.lat, props.location.lon]).addTo(map).bindPopup('Курьер');
  }
}

watch(
  () => props.location,
  (point) => {
    if (!map || !point) return;
    map.setView([point.lat, point.lon], 13);
    if (marker) marker.setLatLng([point.lat, point.lon]);
  },
);

onMounted(() => void initLeaflet());
onBeforeUnmount(() => {
  map?.remove();
  map = null;
  marker = null;
});
</script>
