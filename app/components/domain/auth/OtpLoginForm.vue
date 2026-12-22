<template>
  <form class="flex flex-col gap-3" data-testid="otp-form" @submit.prevent="onVerify">
    <AppInput
      v-model="identifier"
      label="Телефон или email"
      placeholder="+7 900 000-00-00 или ivan@example.com"
      data-testid="otp-identifier"
      :error="identifierError"
      :disabled="step === 'code'"
    />
    <AppInput
      v-model="emailHint"
      label="Email для кода (если нет Telegram)"
      type="email"
      placeholder="ivan@example.com"
      data-testid="otp-email"
      :disabled="step === 'code'"
    />

    <template v-if="step === 'request'">
      <AppButton type="button" :loading="busy" :disabled="!hydrated" data-testid="otp-request" @click="onRequest">
        Получить код
      </AppButton>
    </template>

    <template v-else>
      <p class="text-xs text-ink-3">
        Код отправлен {{ channel === 'telegram' ? 'в Telegram' : 'на email' }}. Действителен 5 минут.
      </p>
      <p v-if="mockCode" class="text-xs text-ink-3" data-testid="otp-mock-code">Mock-код: {{ mockCode }}</p>
      <AppInput
        v-model="code"
        label="Код из письма/Telegram"
        inputmode="numeric"
        autocomplete="one-time-code"
        test-id="otp-code"
        :error="codeError"
      />
      <AppButton type="submit" :loading="busy" data-testid="otp-verify">Войти по коду</AppButton>
      <button
        type="button"
        class="btn btn-ghost btn-sm self-start"
        data-testid="otp-resend"
        :disabled="resendLeft > 0 || busy"
        @click="onRequest"
      >
        {{ resendLeft > 0 ? `Отправить повторно (${resendLeft} с)` : 'Отправить повторно' }}
      </button>
    </template>

    <p v-if="error" class="text-sm text-danger" data-testid="otp-error">{{ error }}</p>
  </form>
</template>

<script setup lang="ts">
/**
 * R1.2c: вход по OTP-коду (шаг «код из Telegram/email»).
 * Используется в /client/login (режим OTP) и гостевом checkout.
 * Таймер повторной отправки — 60 с; ошибки 401/422/429 маппятся в otp-error.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useAuthStore } from '../../../stores/auth';
import { useTenantStore } from '../../../stores/tenant';
import { useUiStore } from '../../../stores/ui';
import { isEmail, isPhone } from '../../../utils/validators';
import { safeRedirectTarget } from '../../../utils/auth-redirect';
import type { AuthSession, OtpChannel } from '../../../types/domains/auth';

const props = withDefaults(
  defineProps<{
    /** Куда вести после успеха (игнорируется при noRedirect). */
    redirectOnSuccess?: string;
    /** Не редиректить (checkout: остаться на форме, только завести сессию). */
    noRedirect?: boolean;
    initialIdentifier?: string;
    /** Имя для создания нового гостя при verify. */
    name?: string;
  }>(),
  { redirectOnSuccess: '/client/menu', noRedirect: false, initialIdentifier: '', name: '' },
);

const emit = defineEmits<{ authenticated: [session: AuthSession] }>();

const auth = useAuthStore();
const tenantStore = useTenantStore();
const uiStore = useUiStore();
const route = useRoute();
const router = useRouter();

const identifier = ref(props.initialIdentifier);
const emailHint = ref('');
const code = ref('');
const step = ref<'request' | 'code'>('request');
const channel = ref<OtpChannel>('email');
const mockCode = ref<string | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);
const identifierError = ref<string | undefined>(undefined);
const codeError = ref<string | undefined>(undefined);
const resendLeft = ref(0);
const hydrated = ref(false);

let timer: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  hydrated.value = true;
});
onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});

function tenantSlug(): string | undefined {
  return tenantStore.slug ?? auth.user?.tenantSlug ?? undefined;
}

function startResendTimer(): void {
  resendLeft.value = 60;
  if (timer) clearInterval(timer);
  timer = setInterval(() => {
    resendLeft.value -= 1;
    if (resendLeft.value <= 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  }, 1000);
}

function validIdentifier(): boolean {
  const raw = identifier.value.trim();
  const ok = raw.includes('@') ? isEmail(raw) : isPhone(raw);
  identifierError.value = ok ? undefined : 'Укажите корректный телефон или email';
  return ok;
}

async function onRequest(): Promise<void> {
  error.value = null;
  if (!validIdentifier()) return;
  busy.value = true;
  try {
    const result = await auth.otpRequest(identifier.value.trim(), tenantSlug(), emailHint.value.trim() || null);
    channel.value = result.channel;
    mockCode.value = result.code ?? null;
    step.value = 'code';
    startResendTimer();
  } catch (cause) {
    error.value = mapOtpError(cause);
  } finally {
    busy.value = false;
  }
}

async function onVerify(): Promise<void> {
  error.value = null;
  codeError.value = /^\d{6}$/.test(code.value.trim()) ? undefined : 'Код — 6 цифр';
  if (codeError.value) return;
  busy.value = true;
  try {
    const session = await auth.otpVerify(identifier.value.trim(), code.value.trim(), tenantSlug(), {
      name: props.name || undefined,
      email: emailHint.value.trim() || null,
    });
    uiStore.addToast('Вы вошли в аккаунт', 'success');
    emit('authenticated', session);
    if (!props.noRedirect) {
      // S16: ?redirect= только внутренние пути (иначе — redirectOnSuccess).
      await router.push(safeRedirectTarget(route.query['redirect'], props.redirectOnSuccess));
    }
  } catch (cause) {
    error.value = mapOtpError(cause);
  } finally {
    busy.value = false;
  }
}

function mapOtpError(cause: unknown): string {
  const candidate = cause as { status?: number; message?: string } | null;
  const status = candidate?.status;
  const message = candidate?.message;
  if (status === 401) return message || 'Неверный код';
  if (status === 429) return message || 'Слишком много попыток — запросите код позже';
  if (status === 422) return message || 'Код истёк или уже использован — запросите новый';
  return message || 'Не удалось выполнить вход по коду';
}
</script>
