<script setup lang="ts">
import LoginForm from '../../components/domain/auth/LoginForm.vue';

definePageMeta({ layout: 'blank' });
</script>

<template>
  <div data-testid="courier-login">
    <h1 class="mb-1 text-lg font-semibold text-ink-1">Вход курьера</h1>
    <p class="mb-4 text-sm text-ink-3">Лента доставок, статусы и заработок.</p>
    <LoginForm redirect-on-success="/courier" />
  </div>
</template>
