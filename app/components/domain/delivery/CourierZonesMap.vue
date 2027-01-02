<template>
  <section class="rounded-lg border border-line p-3" data-testid="courier-zones-map">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-sm font-semibold text-ink-1">Рабочие зоны на карте</h2>
      <div class="flex gap-1" role="tablist">
        <button
          type="button"
          role="tab"
          class="rounded px-2 py-1 text-xs font-medium"
          :class="view === 'couriers' ? 'bg-brand text-white' : 'border border-line text-ink-2'"
          data-testid="zones-view-couriers"
          @click="view = 'couriers'"
        >
          Зоны курьеров
        </button>
        <button
          type="button"
          role="tab"
          class="rounded px-2 py-1 text-xs font-medium"
          :class="view === 'tenant' ? 'bg-brand text-white' : 'border border-line text-ink-2'"
          data-testid="zones-view-tenant"
          @click="view = 'tenant'"
        >
          Зона доставки точки
        </button>
      </div>
    </div>

    <!-- Mock-режим: схематичная SVG-проекция полигонов без внешних тайлов (e2e офлайн). -->
    <div
      v-if="isMockMode()"
      class="relative mt-2 h-56 overflow-hidden rounded-lg bg-brand-soft"
      data-testid="zones-map-schematic"
    >
      <div
        class="absolute inset-0 opacity-30"
        style="background-image: linear-gradient(#c9b9a8 1px, transparent 1px), linear-gradient(90deg, #c9b9a8 1px, transparent 1px); background-size: 24px 24px"
      ></div>
      <svg v-if="schematicShapes.length" class="absolute inset-0 h-full w-full" data-testid="zones-map-polygons">
        <polygon
          v-for="shape in schematicShapes"
          :key="shape.id"
          :points="shape.points"
          :fill="shape.fill"
          :stroke="shape.stroke"
          stroke-width="1.5"
          :data-testid="`zone-polygon-${shape.id}`"
        />
      </svg>
      <p v-else class="absolute inset-0 flex items-center justify-center text-sm text-ink-3" data-testid="zones-map-empty">
        {{ view === 'tenant' ? 'Зона доставки не задана' : 'У курьеров нет зон' }}
      </p>
    </div>

    <!-- Real-режим: Leaflet + OSM с обязательной атрибуцией. -->
    <div v-else ref="mapEl" class="mt-2 h-64 overflow-hidden rounded-lg bg-brand-soft" data-testid="zones-map-tiles"></div>

    <p class="mt-2 text-xs text-ink-3" data-testid="zones-map-caption">
      {{ caption }}
    </p>
  </section>
</template>

<script setup lang="ts">
/**
 * K1: карта рабочих зон курьеров и зоны доставки тенанта (Leaflet+OSM, lazy,
 * SSR-safe). В mock-режиме — схематичная SVG-проекция (e2e офлайн, без тайлов).
 * Полигоны GeoJSON `[lon, lat]` → Leaflet `[lat, lon]`.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { isMockMode } from '../../../services/mock/mockMode';
import { polygonBounds } from '../../../utils/geo';
import type { GeoPolygon } from '../../../types/common';
import type { ZonePolygonEntry } from '../../../types/domains/delivery';

const props = defineProps<{
  tenantPolygon: GeoPolygon | null;
  courierZones: ZonePolygonEntry[];
}>();

const view = ref<'couriers' | 'tenant'>('couriers');

const COURIER_COLOR = '#2f6fed';
const TENANT_COLOR = '#c2703d';

/** Полигоны текущего вида с цветом для отрисовки. */
const shapes = computed<Array<{ id: string; polygon: GeoPolygon; color: string }>>(() => {
  if (view.value === 'tenant') {
    return props.tenantPolygon ? [{ id: 'tenant', polygon: props.tenantPolygon, color: TENANT_COLOR }] : [];
  }
  return props.courierZones.map((zone) => ({ id: zone.id, polygon: zone.polygon, color: COURIER_COLOR }));
});

const caption = computed(() => {
  if (shapes.value.length === 0) {
    return view.value === 'tenant' ? 'Зона доставки точки не задана в настройках.' : 'Ни один курьер не задал рабочую зону.';
  }
  return view.value === 'tenant' ? 'Полигон зоны доставки точки (из настроек).' : `Зоны курьеров: ${shapes.value.length}`;
});

/** Общий bbox всех полигонов вида — для проекции схемы. */
const bounds = computed(() => {
  let lonMin = Infinity;
  let lonMax = -Infinity;
  let latMin = Infinity;
  let latMax = -Infinity;
  for (const shape of shapes.value) {
    const b = polygonBounds(shape.polygon);
    if (!b) continue;
    lonMin = Math.min(lonMin, b.lonMin);
    lonMax = Math.max(lonMax, b.lonMax);
    latMin = Math.min(latMin, b.latMin);
    latMax = Math.max(latMax, b.latMax);
  }
  if (!Number.isFinite(lonMin)) return null;
  // Degenerate bbox (полигон — точка) раздуваем, иначе деление на 0.
  if (lonMax - lonMin < 1e-9) {
    lonMin -= 0.01;
    lonMax += 0.01;
  }
  if (latMax - latMin < 1e-9) {
    latMin -= 0.01;
    latMax += 0.01;
  }
  return { lonMin, lonMax, latMin, latMax };
});

/** SVG-проекция полигонов в проценты вьюпорта (схема, mock-режим). */
const schematicShapes = computed<Array<{ id: string; points: string; fill: string; stroke: string }>>(() => {
  const b = bounds.value;
  if (!b) return [];
  const pad = 8; // проценты отступа, чтобы полигон не упирался в края
  return shapes.value.map((shape) => {
    const ring = shape.polygon.coordinates[0] ?? [];
    const points: string[] = [];
    for (const vertex of ring) {
      const lon = vertex[0] ?? 0;
      const lat = vertex[1] ?? 0;
      const x = pad + ((lon - b.lonMin) / (b.lonMax - b.lonMin)) * (100 - 2 * pad);
      const y = pad + (1 - (lat - b.latMin) / (b.latMax - b.latMin)) * (100 - 2 * pad);
      points.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    }
    return {
      id: shape.id,
      points: points.join(' '),
      fill: `${shape.color}33`,
      stroke: shape.color,
    };
  });
});

const mapEl = ref<HTMLElement | null>(null);
let map: import('leaflet').Map | null = null;
let layerGroup: import('leaflet').LayerGroup | null = null;
type LeafletModule = typeof import('leaflet');
let leaflet: LeafletModule | null = null;

async function initLeaflet(): Promise<void> {
  if (!import.meta.client || isMockMode() || !mapEl.value || map) return;
  const L = await import('leaflet');
  leaflet = L;
  map = L.map(mapEl.value, { scrollWheelZoom: false }).setView([55.75, 37.6], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map);
  layerGroup = L.layerGroup().addTo(map);
  renderPolygons();
}

function renderPolygons(): void {
  if (!map || !layerGroup || !leaflet) return;
  layerGroup.clearLayers();
  const boundsList: Array<[number, number]> = [];
  for (const shape of shapes.value) {
    const ring = shape.polygon.coordinates[0] ?? [];
    const latlngs: Array<[number, number]> = ring.map((vertex) => [vertex[1] ?? 0, vertex[0] ?? 0]);
    boundsList.push(...latlngs);
    leaflet.polygon(latlngs, { color: shape.color, weight: 2, fillOpacity: 0.2 }).addTo(layerGroup);
  }
  if (boundsList.length > 0) {
    map.fitBounds(boundsList, { padding: [16, 16] });
  }
}

watch(shapes, () => renderPolygons());

onMounted(() => void initLeaflet());
onBeforeUnmount(() => {
  map?.remove();
  map = null;
  layerGroup = null;
  leaflet = null;
});
</script>