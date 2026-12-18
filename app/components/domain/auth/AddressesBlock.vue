<template>
  <div data-testid="address-list">
    <p v-if="!auth.isAuthenticated" class="text-sm text-ink-3">Войдите, чтобы управлять адресами доставки.</p>
    <template v-else>
      <ul v-if="addresses.items.length" class="flex flex-col gap-2">
        <li
          v-for="address in addresses.items"
          :key="address.id"
          class="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3 text-sm"
          :data-testid="`address-row-${address.id}`"
        >
          <div class="min-w-0 flex-1">
            <p class="font-medium text-ink-1">{{ address.label }}</p>
            <p class="truncate text-xs text-ink-3">{{ address.text }}</p>
          </div>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            :data-testid="`address-edit-${address.id}`"
            @click="startEdit(address)"
          >
            Изменить
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            :data-testid="`address-delete-${address.id}`"
            @click="onRemove(address.id)"
          >
            Удалить
          </button>
        </li>
      </ul>
      <p v-else class="text-sm text-ink-3">Сохранённых адресов нет.</p>

      <form v-if="form" class="mt-3 flex flex-col gap-2" @submit.prevent="onSubmit">
        <AppInput v-model="form.label" label="Название" placeholder="Дом, работа…" test-id="address-form-label" :error="error ?? undefined" />
        <AppInput v-model="form.text" label="Адрес" placeholder="ул. Ленина, 10" test-id="address-form-text" />
        <div class="flex gap-2">
          <AppButton type="submit" size="sm" :loading="busy" data-testid="address-form-submit">
            {{ editingId ? 'Сохранить' : 'Добавить' }}
          </AppButton>
          <AppButton type="button" size="sm" variant="ghost" data-testid="address-form-cancel" @click="form = null">Отмена</AppButton>
        </div>
      </form>
      <AppButton
        v-else-if="addresses.items.length < 10"
        type="button"
        size="sm"
        data-testid="address-add"
        @click="form = { label: '', text: '' }"
      >
        Добавить адрес
      </AppButton>
      <p v-else class="text-xs text-ink-3">Достигнут лимит — 10 адресов.</p>
      <p v-if="error && !form" class="text-sm text-danger">{{ error }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
/** R1.4c: адресная книга профиля (CRUD, лимит 10). */
import { onMounted, ref } from 'vue';
import { useAuthStore } from '../../../stores/auth';
import { useTenantStore } from '../../../stores/tenant';
import { useAddressesStore } from '../../../stores/addresses';
import type { Address } from '../../../types/domains/auth';

const auth = useAuthStore();
const tenant = useTenantStore();
const addresses = useAddressesStore();

const form = ref<{ label: string; text: string } | null>(null);
const editingId = ref<string | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);

onMounted(() => {
  if (auth.isAuthenticated) void addresses.load(tenant.slug ?? '').catch(() => undefined);
});

function startEdit(address: Address): void {
  editingId.value = address.id;
  form.value = { label: address.label, text: address.text };
  error.value = null;
}

async function onSubmit(): Promise<void> {
  if (!form.value) return;
  if (!form.value.label.trim() || !form.value.text.trim()) {
    error.value = 'Укажите название и адрес';
    return;
  }
  busy.value = true;
  error.value = null;
  try {
    const input = { label: form.value.label, text: form.value.text };
    if (editingId.value) await addresses.update(tenant.slug ?? '', editingId.value, input);
    else await addresses.add(tenant.slug ?? '', input);
    form.value = null;
    editingId.value = null;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить адрес';
  } finally {
    busy.value = false;
  }
}

async function onRemove(id: string): Promise<void> {
  await addresses.remove(tenant.slug ?? '', id).catch((cause) => {
    error.value = cause instanceof Error ? cause.message : 'Не удалось удалить адрес';
  });
}
</script>
