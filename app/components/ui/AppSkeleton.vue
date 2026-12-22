<template>
  <!-- Единый корень (без Fragment v-if/v-else): убирает hydration node mismatch
       на якорях Symbol(v-fgt) при расхождении loading между SSR и клиентом. -->
  <div aria-hidden="true">
    <!-- Вариант «карточки» (A8): сетка-скелетон, повторяющий геометрию реальной
         сетки (те же классы grid) — без layout shift при подстановке данных.
         Формы карточек: медиа-плитка + две строки + футер (цена/кнопка). -->
    <div v-if="cards" class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div v-for="i in cards" :key="i" class="card flex flex-col gap-2 p-4">
        <div class="skeleton-bar aspect-[4/3] w-full" />
        <div class="skeleton-bar h-4 w-2/3" />
        <div class="skeleton-bar h-3 w-full" />
        <div class="mt-auto flex items-center justify-between gap-2 pt-2">
          <div class="skeleton-bar h-4 w-16" />
          <div class="skeleton-bar h-8 w-20" />
        </div>
      </div>
    </div>

    <!-- Вариант «полосы» (дефолт): список строк фиксированной высоты. -->
    <div v-else class="space-y-2">
      <div
        v-for="i in lines"
        :key="i"
        class="skeleton-bar"
        :style="{ height: `${height}px`, width: i === lines ? '70%' : '100%' }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    lines?: number;
    height?: number;
    /** Количество карточек-скелетонов; задано — рендерится сетка вместо полос. */
    cards?: number;
  }>(),
  { lines: 3, height: 16 },
);
</script>