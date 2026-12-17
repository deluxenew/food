<template>
  <div class="card flex flex-col gap-4 p-4" data-testid="product-detail">
    <div>
      <h2 class="text-lg font-semibold text-ink-1">{{ product.name }}</h2>
      <p v-if="product.description" class="mt-1 text-sm text-ink-2">{{ product.description }}</p>
    </div>

    <!-- Медиа-блок (A7): та же логика, что в ProductCard — фото приоритетнее
         иконки; без фото — плитка bg-brand-soft с иконкой (fallback внутри). -->
    <img
      v-if="media.kind === 'photo'"
      :src="media.imageUrl"
      :alt="product.name"
      loading="lazy"
      data-testid="product-detail-image"
      class="aspect-video w-full rounded-lg object-cover"
    />
    <div
      v-else
      class="flex aspect-video w-full items-center justify-center rounded-lg bg-brand-soft"
      data-testid="product-detail-icon"
    >
      <AppIcon :name="media.iconName" :size="48" />
    </div>

    <ModifierSelector
      v-for="group in product.modifierGroups"
      :key="group.id"
      :group="group"
      :model-value="selected[group.id] ?? []"
      @update:model-value="onModifierChange(group.id, $event)"
    />

    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-3">
      <div class="flex items-center gap-2">
        <button type="button" class="btn btn-secondary btn-sm" @click="quantity = Math.max(1, quantity - 1)">−</button>
        <span class="w-6 text-center text-sm" data-testid="quantity">{{ quantity }}</span>
        <button type="button" class="btn btn-secondary btn-sm" @click="quantity += 1">+</button>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="product.oldPrice" data-testid="product-detail-old-price" class="text-sm text-ink-3 line-through">
          <AppMoney :amount="product.oldPrice" />
        </span>
        <AppMoney :amount="totalPrice" class="text-base font-semibold" />
        <AppButton data-testid="add-to-cart-detail" @click="onAdd">Добавить</AppButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useCart } from '../../../composables/useCart';
import { useUiStore } from '../../../stores/ui';
import { resolveProductMedia } from '../../../utils/product-media';
import type { ProductWithModifiers } from '../../../types/domains/menu';
import type { CartModifier } from '../../../types/domains/orders';
import type { ID } from '../../../types/common';

const props = defineProps<{
  product: ProductWithModifiers;
}>();

const cart = useCart();
const uiStore = useUiStore();

const media = computed(() => resolveProductMedia(props.product));

const quantity = ref(1);
const selected = ref<Record<ID, CartModifier[]>>({});

const totalPrice = computed(() => {
  const modifiersTotal = Object.values(selected.value).flat().reduce((acc, modifier) => acc + modifier.priceDelta, 0);
  return (props.product.basePrice + modifiersTotal) * quantity.value;
});

function onModifierChange(groupId: ID, modifiers: CartModifier[]): void {
  selected.value = { ...selected.value, [groupId]: modifiers };
}

function onAdd(): void {
  const modifiers = Object.values(selected.value).flat();
  cart.addProduct(props.product, modifiers, quantity.value);
  uiStore.addToast(`${props.product.name} ×${quantity.value} — в корзине`, 'success');
}
</script>