<template>
  <nav
    class="flex flex-wrap items-center gap-1"
    aria-label="Навигация кабинета курьера"
    data-testid="courier-nav"
  >
    <NuxtLink to="/courier" class="btn btn-ghost btn-sm" data-testid="courier-nav-tasks">Задания</NuxtLink>
    <NuxtLink to="/courier#earnings" class="btn btn-ghost btn-sm" data-testid="courier-nav-earnings">
      Заработок
    </NuxtLink>
    <NuxtLink to="/courier/profile" class="btn btn-ghost btn-sm" data-testid="courier-nav-profile">
      Профиль
    </NuxtLink>
  </nav>
</template>
