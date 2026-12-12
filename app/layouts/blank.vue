<template>
  <div class="relative flex min-h-screen items-center justify-center overflow-hidden bg-surface-2 p-4">
    <div class="blob blob-brand animate-float -left-16 -top-16 h-56 w-56" aria-hidden="true" />
    <div
      class="blob blob-accent animate-float -bottom-20 -right-16 h-64 w-64"
      style="animation-delay: -3s"
      aria-hidden="true"
    />
    <div class="card animate-scale-in relative w-full max-w-sm p-6">
      <slot />
    </div>
  </div>
</template>