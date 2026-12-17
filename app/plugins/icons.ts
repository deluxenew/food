/**
 * Регистрация офлайн-subset иконок Iconify (A4).
 *
 * Коллекции подключаются до рендера (SSR и клиент): Icon-компонент
 * @iconify/vue рендерит SVG синхронно из уже загруженных данных, поэтому
 * внешних запросов к api.iconify.design не происходит.
 */

import { addCollection } from '@iconify/vue';
import foodIcons from '../assets/icons/food-icons.json';
import serviceIcons from '../assets/icons/service-icons.json';

export default defineNuxtPlugin(() => {
  addCollection(foodIcons);
  addCollection(serviceIcons);
});