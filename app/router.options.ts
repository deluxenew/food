import type { RouterOptions } from 'vue-router';

// Nuxt merges this object with the router options it generates itself
// (routes/history are provided by Nuxt), so a partial options object is expected.
export const routerOptions: Partial<RouterOptions> = {
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition ?? { top: 0 };
  },
};

export default routerOptions;