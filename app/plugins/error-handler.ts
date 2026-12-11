/** Централизованный лог ошибок приложения. */

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:error', (error: Error) => {
     
    console.error('[app:error]', error);
  });
});