/** Инициализация темы из cookie / системных настроек. */

import { useTheme } from '../composables/useTheme';

export default defineNuxtPlugin(() => {
  useTheme().init();
});