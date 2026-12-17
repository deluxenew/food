<template>
  <div class="card flex flex-col gap-3 p-3" data-testid="icon-picker">
    <!-- Текущий выбор: превью + имя + «Убрать» -->
    <div
      v-if="model"
      class="flex items-center gap-3 rounded-lg border border-brand bg-brand-soft px-3 py-2"
      data-testid="icon-selected"
    >
      <AppIcon :name="model" :size="32" />
      <span class="text-sm font-medium text-ink-1">{{ model }}</span>
      <button
        type="button"
        class="btn btn-ghost btn-sm ml-auto"
        data-testid="icon-clear"
        @click="clearSelection"
      >
        Убрать
      </button>
    </div>
    <p v-else class="text-sm text-ink-3">
      Иконка не выбрана — будет использована иконка по умолчанию.
    </p>

    <!-- Поиск по имени и русским ключевым словам (debounce 200 мс) -->
    <label class="flex flex-col gap-1 text-sm">
      <span class="font-medium text-ink-2">Поиск иконки</span>
      <input
        v-model="query"
        type="search"
        placeholder="Имя или слово на русском, например «сыр»…"
        data-testid="icon-search"
        class="rounded-lg border border-line bg-surface px-3 py-2 text-ink-1 outline-none focus:border-brand"
        @keyup.escape="query = ''"
      />
    </label>

    <!-- O3: расширенный поиск — только в реальном режиме (админ-пикер) -->
    <button
      v-if="!mockMode"
      type="button"
      role="switch"
      :aria-checked="remoteEnabled"
      class="btn btn-secondary btn-sm w-fit"
      data-testid="icon-remote-toggle"
      @click="onToggleRemote"
    >
      Расширенный поиск{{ remoteEnabled ? ': включён' : '' }}
    </button>
    <p v-if="remoteEnabled && remoteLoading" class="text-xs text-ink-3" data-testid="icon-remote-loading">
      Ищем в Iconify API…
    </p>
    <p v-if="remoteError" class="text-xs text-warning" data-testid="icon-remote-error">
      {{ remoteError }}
    </p>

    <!-- Табы наборов -->
    <div class="flex gap-1 border-b border-line" role="tablist" aria-label="Набор иконок">
      <button
        v-for="collection in COLLECTIONS"
        :key="collection.prefix"
        type="button"
        role="tab"
        :aria-selected="activePrefix === collection.prefix"
        :data-testid="`icon-tab-${collection.prefix}`"
        class="px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        :class="activePrefix === collection.prefix ? 'border-b-2 border-brand text-brand' : 'text-ink-3'"
        @click="activePrefix = collection.prefix"
      >
        {{ collection.label }}
      </button>
    </div>

    <p class="text-xs text-ink-3" data-testid="icon-count">Найдено: {{ displayIcons.length }}</p>

    <!-- Сетка превью: role=listbox/option, стрелки перемещают фокус, Enter выбирает -->
    <div
      v-if="visibleIcons.length > 0"
      class="grid max-h-72 grid-cols-6 gap-2 overflow-y-auto sm:grid-cols-8"
      role="listbox"
      aria-label="Иконки"
      @keydown="onGridKeydown"
      @keyup.escape="query = ''"
    >
      <button
        v-for="fullName in visibleIcons"
        :key="fullName"
        type="button"
        role="option"
        :aria-selected="model === fullName"
        :aria-label="optionLabel(fullName)"
        :data-testid="optionTestId(fullName)"
        class="flex items-center justify-center rounded-lg border p-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        :class="
          model === fullName
            ? 'border-brand bg-brand-soft'
            : 'border-line bg-surface hover:bg-surface-3'
        "
        @click="select(fullName)"
      >
        <!-- O3: remote-результаты показываем SVG с Iconify API через <img> (только админ) -->
        <img
          v-if="usingRemote"
          :src="buildIconSvgUrl(fullName) ?? undefined"
          :alt="fullName"
          width="32"
          height="32"
          class="h-8 w-8"
          data-testid="icon-remote-preview"
        />
        <AppIcon v-else :name="fullName" :size="32" />
      </button>
    </div>
    <p v-else class="py-4 text-center text-sm text-ink-3">
      Ничего не найдено — попробуйте другое слово или смените набор.
    </p>

    <!-- O3: имя вне локального subset → витрина покажет DEFAULT_ICON (без автозаписи) -->
    <p v-if="remoteWarning" class="text-xs text-warning" data-testid="icon-remote-warning">
      {{ remoteWarning }}
    </p>

    <button
      v-if="displayIcons.length > visibleIcons.length"
      type="button"
      class="btn btn-secondary btn-sm self-center"
      data-testid="icon-show-more"
      @click="visibleCount += PAGE_SIZE"
    >
      Показать ещё
    </button>
  </div>
</template>

<script setup lang="ts">
/**
 * IconPicker — выбор иконки меню из локального offline-subset (A4).
 *
 * Поиск — по имени иконки и русским ключевым словам (icon-keywords.json),
 * debounce 200 мс. Табы переключают набор (fluent-emoji / fluent-color).
 * Сетка по 64 превью с «Показать ещё»; пустое состояние при нуле результатов.
 *
 * O3: в реальном режиме (isMockMode() === false) доступен тумблер
 * «Расширенный поиск»: debounce 300 мс, AbortController для предыдущего
 * запроса, превью SVG через api.iconify.design в <img>. Витрина и mock-режим
 * этот код не используют — subset + DEFAULT_ICON остаются базой и fallback.
 * Выбранное имя — тот же формат `prefix:name`; если имени нет в subset,
 * показывается предупреждение с советом добавить его в scripts/build-icons.mjs
 * (без автоматической записи).
 *
 * A11y: табlist/tab для наборов, listbox/option для сетки (стрелки — фокус,
 * Enter — выбор, Escape — сброс поиска), focus-visible на токенах бренда.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
// Явный импорт вместо авто-import Nuxt — компонент покрыт unit-тестами
// @vue/test-utils, где авто-import отсутствует (конвенция domain-слоя:
// явные импорты vue, см. composables/domain).
import AppIcon from '../../ui/AppIcon.vue';
import { isMockMode } from '../../../services/mock/mockMode';
import { useIconifySearch } from '../../../composables/useIconifySearch';
import { buildIconSvgUrl } from '../../../utils/iconify-api';
import { hasIcon } from '../../../utils/icons';
import foodIcons from '../../../assets/icons/food-icons.json';
import iconKeywords from '../../../assets/icons/icon-keywords.json';
import serviceIcons from '../../../assets/icons/service-icons.json';

const model = defineModel<string | null>({ default: null });

const PAGE_SIZE = 64;
const DEBOUNCE_MS = 200;

const keywords = iconKeywords as Record<string, string[]>;

const NAMES_BY_PREFIX: Record<string, string[]> = {
  'fluent-emoji': Object.keys(foodIcons.icons).sort(),
  'fluent-color': Object.keys(serviceIcons.icons).sort(),
};

const COLLECTIONS = [
  { prefix: 'fluent-emoji', label: 'Еда (Fluent Emoji)' },
  { prefix: 'fluent-color', label: 'Служебные (Fluent Color)' },
];

const mockMode = isMockMode();
const remoteEnabled = ref(false);
const remoteWarning = ref<string | null>(null);
// refs из composable должны быть top-level в script setup — иначе шаблон их не развернёт.
const {
  icons: remoteIcons,
  loading: remoteLoading,
  error: remoteError,
  schedule: scheduleRemote,
  cancel: cancelRemote,
} = useIconifySearch();

const activePrefix = ref('fluent-emoji');
const query = ref('');
const search = ref('');
const visibleCount = ref(PAGE_SIZE);

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  const names = NAMES_BY_PREFIX[activePrefix.value] ?? [];
  if (!q) return names;
  return names.filter((name) => {
    if (name.includes(q)) return true;
    const words = keywords[`${activePrefix.value}:${name}`] ?? [];
    return words.some((word) => word.includes(q));
  });
});

/** Remote-результаты включаются только при включённом тумблере и непустом запросе. */
const usingRemote = computed(
  () =>
    remoteEnabled.value &&
    !mockMode &&
    search.value.trim().length > 0 &&
    remoteIcons.value.length > 0,
);
/** Полные имена `prefix:name` (локальные собираем из активного набора). */
const displayIcons = computed(() =>
  usingRemote.value ? remoteIcons.value : filtered.value.map((name) => `${activePrefix.value}:${name}`),
);
const visibleIcons = computed(() => displayIcons.value.slice(0, visibleCount.value));

// Debounce локального поиска: серия набиваний → один пересчёт после 200 мс.
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
watch(query, (value) => {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    search.value = value;
  }, DEBOUNCE_MS);
  // O3: расширенный поиск — debounce 300 мс + отмена предыдущего запроса.
  if (remoteEnabled.value) scheduleRemote(value);
  else cancelRemote();
  remoteWarning.value = null;
});

onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer);
  cancelRemote();
});

// Новый запрос/набор/источник результатов — пагинация с начала.
watch([search, activePrefix, usingRemote], () => {
  visibleCount.value = PAGE_SIZE;
});

function onToggleRemote(): void {
  remoteEnabled.value = !remoteEnabled.value;
  if (!remoteEnabled.value) {
    cancelRemote();
    remoteWarning.value = null;
  } else if (query.value.trim()) {
    scheduleRemote(query.value);
  }
}

/** Идентификатор опции тот же, что и раньше: `icon-option-fluent-emoji-burrito`. */
function optionTestId(fullName: string): string {
  return `icon-option-${fullName.replace(':', '-')}`;
}

/** Доступное имя опции: русские ключевые слова, иначе — полное имя. */
function optionLabel(fullName: string): string {
  const words = keywords[fullName];
  return words && words.length > 0 ? words.join(', ') : fullName;
}

function select(fullName: string): void {
  model.value = fullName;
  if (!hasIcon(fullName)) {
    remoteWarning.value =
      `Иконка ${fullName} есть только в Iconify API. На витрине будет показана иконка по умолчанию. ` +
      `Чтобы добавить её в офлайн-subset, внесите имя в scripts/build-icons.mjs и выполните npm run icons:subset.`;
  } else {
    remoteWarning.value = null;
  }
}

function clearSelection(): void {
  model.value = null;
  remoteWarning.value = null;
}

/** Стрелки в сетке перемещают фокус между опциями (кольцом); Enter — штатный клик кнопки. */
function onGridKeydown(event: KeyboardEvent): void {
  const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
  const backward = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
  if (!forward && !backward) return;
  const container = event.currentTarget as HTMLElement;
  const options = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="option"]'));
  if (options.length === 0) return;
  const current = options.indexOf(document.activeElement as HTMLButtonElement);
  event.preventDefault();
  const next = current === -1 ? 0 : (current + (forward ? 1 : -1) + options.length) % options.length;
  options[next]?.focus();
}
</script>
