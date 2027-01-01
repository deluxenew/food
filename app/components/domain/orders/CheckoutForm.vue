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
    <!-- Адрес с геоподсказками: выбор подсказки добавляет координаты (тариф доставки). -->
    <AddressAutocomplete
      v-if="channel === 'delivery'"
      v-model="values.deliveryAddress"
      label="Адрес доставки"
      test-id="checkout-address"
      :error="errors.deliveryAddress"
      :invalid="Boolean(errors.deliveryAddress)"
      @pick="onAddressPick"
      @clear-coords="onAddressCleared"
    />

    <!-- Предзаказ ко времени: asap (по умолчанию) или пресеты +30м/+1ч/+2ч/+4ч. -->
    <ScheduleSelector v-model="values.scheduledAt" />

    <!-- QR-контекст: гость сканировал код стола — заказ уйдёт с tableId/tableLabel. -->
    <p v-if="tableStore.isResolved" class="text-sm text-ink-2" data-testid="checkout-table-note">
      Заказ за столом «{{ tableStore.label }}»
    </p>
    <!-- R1.4c: выбор сохранённого адреса и сохранение нового -->
    <div v-if="channel === 'delivery' && auth.isAuthenticated" class="flex flex-col gap-2 rounded-lg border border-line p-3">
      <label class="flex flex-col gap-1 text-sm">
        <span class="font-medium text-ink-2">Сохранённый адрес</span>
        <select
          :value="selectedAddressId"
          class="rounded-lg border border-line bg-surface px-3 py-2 text-ink-1"
          data-testid="checkout-address-picker"
          @change="onPickAddress"
        >
          <option value="">— не выбран —</option>
          <option v-for="address in addresses.items" :key="address.id" :value="address.id">
            {{ address.label }}: {{ address.text }}
          </option>
        </select>
      </label>
      <label class="flex items-center gap-2 text-sm text-ink-2">
        <input v-model="saveAddress" type="checkbox" data-testid="checkout-address-save" />
        Сохранить этот адрес в книге адресов
      </label>
    </div>
    <AppInput
      v-model="values.promoCode"
      label="Промокод"
      placeholder="SHAWARMA10"
      test-id="checkout-promo"
    />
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
import AddressAutocomplete from './AddressAutocomplete.vue';
import ScheduleSelector from './ScheduleSelector.vue';
import { useAuthStore } from '../../../stores/auth';
import { useTableStore } from '../../../stores/table';
import { useTenantStore } from '../../../stores/tenant';
import { useAddressesStore } from '../../../stores/addresses';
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
const auth = useAuthStore();
const tableStore = useTableStore();
const tenant = useTenantStore();
const addresses = useAddressesStore();
/** R1.4c: выбранный сохранённый адрес и флаг сохранения нового. */
const selectedAddressId = ref('');
const saveAddress = ref(false);

onMounted(() => {
  if (auth.isAuthenticated) void addresses.load(tenant.slug ?? '').catch(() => undefined);
});

function onPickAddress(event: Event): void {
  const id = (event.target as HTMLSelectElement).value;
  selectedAddressId.value = id;
  const address = addresses.items.find((item) => item.id === id);
  if (address) values.deliveryAddress = address.text;
}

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
  scheduledAt: null,
  deliveryLat: null,
  deliveryLon: null,
});

/** Геоподсказка: выбор ставит координаты адреса в заказ. */
function onAddressPick(coords: { lat: number; lon: number }): void {
  values.deliveryLat = coords.lat;
  values.deliveryLon = coords.lon;
}

/** Ручной ввод адреса: координаты сбрасываются (адрес только текстом). */
function onAddressCleared(): void {
  values.deliveryLat = null;
  values.deliveryLon = null;
}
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
      // R1.4c: сохраняем новый адрес по явному выбору пользователя (после заказа).
      if (saveAddress.value && auth.isAuthenticated && values.deliveryAddress.trim()) {
        void addresses
          .add(tenant.slug ?? '', { label: 'Адрес доставки', text: values.deliveryAddress.trim() })
          .catch(() => undefined);
      }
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