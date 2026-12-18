<template>
  <form class="flex flex-col gap-3" data-testid="checkout-form" @submit.prevent="onSubmit">
    <div class="flex gap-2">
      <button
        type="button"
        class="btn btn-sm flex-1"
        :class="channel === 'pickup' ? 'btn-primary' : 'btn-secondary'"
        data-testid="channel-pickup"
        @click="setChannel('pickup')"
      >
        Самовывоз
      </button>
      <button
        type="button"
        class="btn btn-sm flex-1"
        :class="channel === 'delivery' ? 'btn-primary' : 'btn-secondary'"
        data-testid="channel-delivery"
        @click="setChannel('delivery')"
      >
        Доставка
      </button>
    </div>

    <AppInput v-model="values.customerName" label="Имя" data-testid="checkout-name" :error="errors.customerName" />
    <AppInput v-model="values.customerPhone" label="Телефон" placeholder="+7..." data-testid="checkout-phone" :error="errors.customerPhone" />
    <AppInput
      v-if="channel === 'delivery'"
      v-model="values.deliveryAddress"
      label="Адрес доставки"
      data-testid="checkout-address"
      :error="errors.deliveryAddress"
    />
    <AppInput v-model="values.promoCode" label="Промокод" placeholder="SHAWARMA10" />
    <AppInput v-model="values.note" label="Комментарий к заказу" />

    <PaymentMethodSelector v-model="values.paymentMethodId" :methods="paymentMethods" />

    <!-- R1.2c: опциональный вход по OTP-коду перед оформлением (гость может не использовать) -->
    <div class="rounded-lg border border-line p-3">
      <button
        type="button"
        class="btn btn-ghost btn-sm"
        data-testid="checkout-otp-toggle"
        @click="showOtp = !showOtp"
      >
        Войти по коду (необязательно)
      </button>
      <OtpLoginForm
        v-if="showOtp"
        no-redirect
        :initial-identifier="values.customerPhone"
        :name="values.customerName"
        @authenticated="onOtpAuthenticated"
      />
    </div>

    <p v-if="formError" class="text-sm text-danger" data-testid="checkout-error">{{ formError }}</p>

    <AppButton type="submit" :loading="loading" :disabled="!hydrated" data-testid="checkout-submit">
      Оформить заказ
    </AppButton>
  </form>
</template>

<script setup lang="ts">
import { useCart } from '../../../composables/useCart';
import { useCheckout, type CheckoutFormValues } from '../../../composables/domain/orders/useCheckout';
import { usePayments } from '../../../composables/domain/payments/usePayments';
import OtpLoginForm from '../auth/OtpLoginForm.vue';
import type { AuthSession } from '../../../types/domains/auth';
import type { Order } from '../../../types/domains/orders';

const props = defineProps<{
  tenantSlug: string;
}>();

const emit = defineEmits<{
  submitted: [order: Order];
}>();

const cart = useCart();
const checkout = useCheckout(() => props.tenantSlug);
const payments = usePayments(() => props.tenantSlug);

const channel = computed(() => cart.channel.value);
const setChannel = cart.setChannel;
const paymentMethods = computed(() => payments.methods.value);

const values = reactive<CheckoutFormValues>({
  customerName: '',
  customerPhone: '',
  deliveryAddress: '',
  promoCode: '',
  paymentMethodId: '',
  note: '',
});
const errors = ref<Partial<Record<keyof CheckoutFormValues, string>>>({});
/** R1.2c: раскрыт ли блок входа по OTP (по умолчанию закрыт — гость оформляет как раньше). */
const showOtp = ref(false);

function onOtpAuthenticated(session: AuthSession): void {
  if (!values.customerName.trim()) values.customerName = session.user.name;
  if (!values.customerPhone.trim() && session.user.phone) values.customerPhone = session.user.phone;
}
/** N9-5: ошибка целостности корзины (повреждённый модификатор). */
const formError = ref<string | null>(null);
const loading = ref(false);
/** До гидрации кнопка disabled — нативная отправка формы заблокирована. */
const hydrated = ref(false);
onMounted(() => {
  hydrated.value = true;
});

onMounted(() => {
  // Checkout'у нужны только методы оплаты (статика) — история платежей
  // требует авторизации (staff), гостю её тянуть не нужно.
  void payments.loadMethodsOnly();
});

async function onSubmit(): Promise<void> {
  loading.value = true;
  try {
    const result = await checkout.submit(values);
    errors.value = result.errors;
    formError.value = result.error ?? null;
    if (result.order) {
      // Сначала emit (редирект), потом очистка корзины — иначе очистка
      // размонтирует форму до emit и navigation потеряется.
      emit('submitted', result.order);
      cart.clear();
    }
  } finally {
    loading.value = false;
  }
}
</script>