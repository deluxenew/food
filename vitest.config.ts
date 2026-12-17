import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // .vue-компоненты в unit-тестах (tests/unit/components) — остальным
  // тестам плагин безразличен.
  plugins: [vue()],
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.spec.ts'],
    reporters: ['default'],
  },
});