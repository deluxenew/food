import type { RouterOptions } from 'vue-router';

export const routerOptions: RouterOptions = {
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition ?? { top: 0 };
  },
};

export default routerOptions;