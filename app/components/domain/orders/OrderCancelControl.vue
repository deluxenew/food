<template>
  <div v-if="canCancel(order)" class="flex flex-col gap-2" :data-testid="`order-cancel-box-${order.id}`">
    <button
      type="button"
      class="btn btn-ghost btn-sm shrink-0 text-danger"
      :data-testid="`order-cancel-${order.id}`"
      @click="open = !open"
    >
      {{ open ? 'Закрыть' : 'Отменить заказ' }}
    </button>
    <form v-if="open" class="flex flex-col gap-2" @submit.prevent="onConfirm">
      <AppInput
        v-model="reason"
        label="Причина отмены"
        placeholder="Передумал(а)"
        :test-id="`order-cancel-reason-${order.id}`"
        :error="error ?? undefined"
      />
      <div class="flex gap-2">
        <AppButton
          type="submit"
          size="sm"
          :loading="busy"
          :data-testid="`order-cancel-confirm-${order.id}`"
        >
          Подтвердить отмену
        </AppButton>
        <AppButton
          type="button"
          size="sm"
          variant="ghost"
          :data-testid="`order-cancel-dismiss-${order.id}`"
          @click="close"
        >
          Оставить заказ
        </AppButton>
      </div>
    </form>
    <p v-if="error" class="text-sm text-danger" :data-testid="`order-cancel-error-${order.id}`">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
/** R1.5b: кнопка/форма отмены заказа клиентом (backend R1.5a). */
import { ref } from 'vue';
import { useOrderCancel } from '../../../composables/domain/orders/useOrderCancel';
import type { Order } from '../../../types/domains/orders';

const props = defineProps<{
  order: Order;
  tenantSlug: string;
  guestToken?: string;
}>();
const emit = defineEmits<{ cancelled: [order: Order] }>();

const { canCancel, cancel, message } = useOrderCancel();
const open = ref(false);
const reason = ref('');
const busy = ref(false);
const error = ref<string | null>(null);

function close(): void {
  open.value = false;
  error.value = null;
}

async function onConfirm(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    const updated = await cancel(props.tenantSlug, props.order, reason.value, { guestToken: props.guestToken });
    emit('cancelled', updated);
    close();
  } catch (cause) {
    error.value = message(cause);
  } finally {
    busy.value = false;
  }
}
</script>
