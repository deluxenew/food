<script setup lang="ts">
/**
 * P2-4: анти-FOUC темы — класс .dark применяется инлайн-скриптом ДО первой
 * отрисовки (cookie sp_theme либо системные настройки), иначе пользователи
 * тёмной темы видят белую вспышку до гидрации theme.client.ts.
 */
useHead({
  script: [
    {
      innerHTML:
        '(function(){try{var m=/sp_theme=(dark|light)/.exec(document.cookie);' +
        'var d=m?m[1]==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;' +
        'document.documentElement.classList.toggle("dark",d);}catch(e){}})();',
    },
  ],
});
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <AppToast />
</template>
