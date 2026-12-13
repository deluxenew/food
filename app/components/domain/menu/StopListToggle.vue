<template>
  <button
    type="button"
    class="btn btn-sm"
    :class="product.isStopList ? 'btn-danger' : 'btn-secondary'"
    :data-testid="`stop-list-toggle-${product.id}`"
    @click="onToggle"
  >
    {{ product.isStopList ? 'Вернуть в меню' : 'В stop-list' }}
  </button>
</template>

<script setup lang="ts">
import { menuApi } from '../../../services/api/endpoints/menu';
import { useUiStore } from '../../../stores/ui';
import type { Product } from '../../../types/domains/menu';

const props = defineProps<{
  product: Product;
}>();

const emit = defineEmits<{
  toggled: [product: Product];
}>();

const uiStore = useUiStore();
const loading = ref(false);

async function onToggle(): Promise<void> {
  loading.value = true;
  try {
    // Тенант берём из самой позиции — у Product есть tenantSlug.
    const updated = await menuApi.toggleStopList(props.product.id, !props.product.isStopList, props.product.tenantSlug);
    uiStore.addToast(updated.isStopList ? 'Товар скрыт с витрины' : 'Товар снова в меню', 'info');
    emit('toggled', updated);
  } finally {
    loading.value = false;
  }
}
</script>