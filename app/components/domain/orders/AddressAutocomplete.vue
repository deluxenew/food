<template>
  <div class="relative flex flex-col text-sm" data-testid="address-autocomplete">
    <span v-if="label" class="font-medium text-ink-2">{{ label }}</span>
    <input
      :value="model"
      type="text"
      :placeholder="placeholder"
      :aria-invalid="invalid || undefined"
      :data-testid="testId"
      class="rounded-lg border border-line bg-surface px-3 py-2 text-ink-1 outline-none focus:border-brand"
      @input="onInput"
      @blur="open = false"
    />
    <span v-if="error" class="text-xs text-danger">{{ error }}</span>

    <!-- Подсказки Photon: выбор ставит текст + координаты (доставка по тарифу). -->
    <ul
      v-if="open && suggestions.length > 0"
      class="absolute top-full z-20 mt-1 w-full overflow-hidden rounded-lg border border-line bg-surface shadow-sm"
      data-testid="address-suggestions"
    >
      <li v-for="suggestion in suggestions" :key="suggestion.label">
        <button
          type="button"
          class="block w-full px-3 py-2 text-left text-ink-1 hover:bg-surface-2"
          data-testid="address-suggestion"
          @mousedown.prevent
          @click="pick(suggestion)"
        >
          {{ suggestion.label }}
        </button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { geoApi } from '../../../services/api/endpoints/geo';
import type { GeoSuggestion } from '../../../types/domains/geo';

/**
 * Адрес с геоподсказками (GET /geo/autocomplete, debounce 350 мс).
 * Ручной ввод координаты сбрасывает (clear-coords); выбор подсказки —
 * pick({lat, lon}). Устаревшие ответы отбрасываются счётчиком запросов.
 */
const model = defineModel<string>({ default: '' });

withDefaults(
  defineProps<{
    label?: string;
    placeholder?: string;
    testId?: string;
    error?: string;
    invalid?: boolean;
  }>(),
  { placeholder: 'Улица, дом, квартира', invalid: false },
);

const emit = defineEmits<{
  pick: [coords: { lat: number; lon: number }];
  clearCoords: [];
}>();

const DEBOUNCE_MS = 350;
const MIN_QUERY_LENGTH = 2;

const open = ref(false);
const suggestions = ref<GeoSuggestion[]>([]);
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
/** Счётчик запросов: ответ старого запроса отбрасывается. */
let requestSeq = 0;

onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer);
});

function onInput(event: Event): void {
  model.value = (event.target as HTMLInputElement).value;
  // Ручной ввод отменяет координаты выбранной подсказки.
  // (camelCase — паритет declares; родитель слушает @clear-coords.)
  emit('clearCoords');
  scheduleSearch(model.value);
}

function scheduleSearch(query: string): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  const q = query.trim();
  if (q.length < MIN_QUERY_LENGTH) {
    suggestions.value = [];
    open.value = false;
    return;
  }
  debounceTimer = setTimeout(() => void search(q), DEBOUNCE_MS);
}

async function search(query: string): Promise<void> {
  const seq = ++requestSeq;
  try {
    const rows = await geoApi.autocomplete(query);
    if (seq !== requestSeq) return; // Ответ устарел — игнорируем.
    suggestions.value = rows;
    open.value = rows.length > 0;
  } catch {
    if (seq !== requestSeq) return;
    suggestions.value = [];
    open.value = false;
  }
}

function pick(suggestion: GeoSuggestion): void {
  model.value = suggestion.label;
  open.value = false;
  suggestions.value = [];
  emit('pick', { lat: suggestion.lat, lon: suggestion.lon });
}
</script>