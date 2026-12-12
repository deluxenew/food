<template>
  <div class="card overflow-x-auto">
    <table class="w-full text-sm">
      <thead>
        <tr class="border-b border-line text-left text-ink-3">
          <th v-for="column in columns" :key="column.key" class="px-3 py-2 font-medium sm:px-4">
            {{ column.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in rows" :key="rowKey ? String(row[rowKey]) : index" class="border-b border-line last:border-0">
          <td v-for="column in columns" :key="column.key" class="px-3 py-2 text-ink-1 sm:px-4">
            <slot :name="`cell-${column.key}`" :row="row" :value="row[column.key]">
              {{ row[column.key] ?? '—' }}
            </slot>
          </td>
        </tr>
        <tr v-if="rows.length === 0">
          <td :colspan="columns.length" class="px-4 py-6 text-center text-ink-3">
            Нет данных
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import type { TableColumn } from '../../types/common';

withDefaults(
  defineProps<{
    columns: TableColumn[];
    rows: Array<Record<string, unknown>>;
    /** Ключ колонки для :key строк (опционально). */
    rowKey?: string;
  }>(),
  {},
);
</script>