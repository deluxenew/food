<template>
  <div class="card flex flex-col gap-4 p-4" data-testid="product-detail">
    <div>
      <h2 class="text-lg font-semibold text-ink-1">{{ product.name }}</h2>
      <p v-if="product.description" class="mt-1 text-sm text-ink-2">{{ product.description }}</p>
    </div>

    <img
      v-if="product.imageUrl"
      :src="product.imageUrl"
      :alt="product.name"
      data-testid="product-detail-image"
      class="h-40 w-full rounded-lg object-cover"
    />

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
import { useCart } from '../../../composables/useCart';
import { useUiStore } from '../../../stores/ui';
import type { ProductWithModifiers } from '../../../types/domains/menu';
import type { CartModifier } from '../../../types/domains/orders';
import type { ID } from '../../../types/common';

const props = defineProps<{
  product: ProductWithModifiers;
}>();

const cart = useCart();
const uiStore = useUiStore();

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