<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useMenuAdmin } from '../../../composables/domain/menu/useMenuAdmin';
import ModifierGroupEditor from '../../../components/domain/menu/ModifierGroupEditor.vue';
import ConfirmDelete from '../../../components/ui/ConfirmDelete.vue';
import { formatAmount, toCents } from '../../../utils/money';
import type {
  ModifierGroup,
  ModifierOptionPayload,
  ModifierPayload,
} from '../../../types/domains/menu';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
// Getter, а не снимок: slug резолвится в момент вызова (P2-2).
const admin = useMenuAdmin(computed(() => tenantStore.slug ?? ''));

const products = computed(() => admin.products.value);
const productOptions = computed(() =>
  products.value.map((product) => ({ value: product.id, label: product.name })),
);
const selectedProductId = ref('');

// Модалка группы (создание/редактирование).
const groupModalOpen = ref(false);
const editingGroup = ref<ModifierGroup | null>(null);

// Модалка опции (создание/редактирование внутри группы).
const optionModalOpen = ref(false);
const optionTarget = ref<{ groupId: string; optionId: string | null }>({ groupId: '', optionId: null });
const optionName = ref('');
const optionPriceInput = ref('');
const optionIsDefault = ref(false);
const optionError = ref<string | null>(null);

const deleteGroupTarget = ref<ModifierGroup | null>(null);
const deleteOptionTarget = ref<{ groupId: string; optionId: string } | null>(null);

onMounted(() => {
  if (tenantStore.slug) {
    void admin.loadAdmin();
  }
});

function openCreateGroup(): void {
  admin.resetAdmin();
  editingGroup.value = null;
  groupModalOpen.value = true;
}

function openEditGroup(group: ModifierGroup): void {
  admin.resetAdmin();
  editingGroup.value = group;
  groupModalOpen.value = true;
}

function closeGroupModal(): void {
  groupModalOpen.value = false;
  editingGroup.value = null;
  admin.resetAdmin();
}

async function onGroupSubmit(payload: ModifierPayload): Promise<void> {
  if (editingGroup.value) {
    const ok = await admin.updateModifier(editingGroup.value.id, payload);
    if (ok) closeGroupModal();
    return;
  }
  if (!selectedProductId.value) {
    admin.store.adminError = 'Сначала выберите товар, к которому привязана группа';
    return;
  }
  const ok = await admin.createModifier(selectedProductId.value, payload);
  if (ok) closeGroupModal();
}

function openCreateOption(groupId: string): void {
  admin.resetAdmin();
  optionTarget.value = { groupId, optionId: null };
  optionName.value = '';
  optionPriceInput.value = '';
  optionIsDefault.value = false;
  optionError.value = null;
  optionModalOpen.value = true;
}

function openEditOption(groupId: string, optionId: string, name: string, priceDelta: number, isDefault: boolean): void {
  admin.resetAdmin();
  optionTarget.value = { groupId, optionId };
  optionName.value = name;
  optionPriceInput.value = formatAmount(priceDelta);
  optionIsDefault.value = isDefault;
  optionError.value = null;
  optionModalOpen.value = true;
}

function closeOptionModal(): void {
  optionModalOpen.value = false;
  admin.resetAdmin();
}

async function onOptionSubmit(): Promise<void> {
  optionError.value = null;
  const trimmedName = optionName.value.trim();
  if (!trimmedName) {
    optionError.value = 'Укажите название опции';
    return;
  }
  if (trimmedName.length > 100) {
    optionError.value = 'Название — не длиннее 100 символов';
    return;
  }
  const priceRaw = optionPriceInput.value.trim();
  if (priceRaw && !/^-?\d+([.,]\d+)?$/.test(priceRaw)) {
    optionError.value = 'Наценка — число, например 50 или 50.00';
    return;
  }
  const payload: ModifierOptionPayload = {
    name: trimmedName,
    priceDeltaCents: optionPriceInput.value.trim() ? toCents(optionPriceInput.value) : 0,
    isDefault: optionIsDefault.value,
  };
  const { groupId, optionId } = optionTarget.value;
  const ok = optionId
    ? await admin.updateOption(groupId, optionId, payload)
    : await admin.createOption(groupId, payload);
  if (ok) closeOptionModal();
}

async function onDeleteGroup(): Promise<void> {
  if (!deleteGroupTarget.value) return;
  const ok = await admin.deleteModifier(deleteGroupTarget.value.id);
  if (ok) deleteGroupTarget.value = null;
}

async function onDeleteOption(): Promise<void> {
  if (!deleteOptionTarget.value) return;
  const ok = await admin.deleteOption(deleteOptionTarget.value.groupId, deleteOptionTarget.value.optionId);
  if (ok) deleteOptionTarget.value = null;
}

function groupName(groupId: string): string {
  return admin.modifierGroups.value.find((group) => group.id === groupId)?.name ?? '';
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <h1 class="text-xl font-semibold text-ink-1">Модификаторы</h1>
      <div class="flex items-end gap-2">
        <AppSelect
          v-model="selectedProductId"
          label="Товар для новой группы"
          :options="productOptions"
          placeholder="Выберите товар"
          test-id="modifier-product"
        />
        <AppButton label="Создать группу" data-testid="modifier-create-open" @click="openCreateGroup" />
      </div>
    </div>

    <p v-if="admin.error.value && !groupModalOpen && !optionModalOpen" class="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="admin-error">
      {{ admin.error.value }}
    </p>

    <AppSkeleton v-if="admin.loading.value && admin.modifierGroups.value.length === 0" :lines="3" />

    <div v-else-if="admin.modifierGroups.value.length === 0" class="card p-4 text-sm text-ink-3">
      Групп модификаторов пока нет. Выберите товар и создайте первую группу.
    </div>

    <div v-else class="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <fieldset
        v-for="group in admin.modifierGroups.value"
        :key="group.id"
        class="card p-4"
        :data-testid="`modifier-group-${group.id}`"
      >
        <legend class="px-1 text-sm font-semibold text-ink-1">
          {{ group.name }}
          <span class="ml-1 text-xs font-normal text-ink-3">
            {{ group.required ? 'обязательна' : 'необязательна' }} ·
            {{ group.selectionType === 'single' ? 'один из' : 'до' }} {{ group.maxSelections }}
          </span>
        </legend>

        <ul class="mt-2 space-y-1 text-sm">
          <li
            v-for="option in group.options"
            :key="option.id"
            class="flex items-center justify-between gap-2"
            :data-testid="`modifier-option-${option.id}`"
          >
            <span class="text-ink-2">
              {{ option.name }}
              <AppBadge v-if="option.isDefault" label="по умолчанию" tone="neutral" />
            </span>
            <span class="flex items-center gap-2">
              <span class="text-xs text-ink-3">
                <AppMoney v-if="option.priceDelta !== 0" :amount="option.priceDelta" />
                <span v-else>—</span>
              </span>
              <AppButton
                variant="ghost"
                size="sm"
                label="Изменить"
                :data-testid="`option-edit-${option.id}`"
                @click="openEditOption(group.id, option.id, option.name, option.priceDelta, option.isDefault)"
              />
              <AppButton
                variant="danger"
                size="sm"
                label="Убрать"
                :data-testid="`option-delete-${option.id}`"
                @click="deleteOptionTarget = { groupId: group.id, optionId: option.id }"
              />
            </span>
          </li>
        </ul>

        <div class="mt-3 flex items-center gap-2">
          <AppButton
            variant="secondary"
            size="sm"
            label="Добавить опцию"
            :data-testid="`option-add-${group.id}`"
            @click="openCreateOption(group.id)"
          />
          <AppButton
            variant="ghost"
            size="sm"
            label="Редактировать группу"
            :data-testid="`modifier-edit-${group.id}`"
            @click="openEditGroup(group)"
          />
          <AppButton
            variant="danger"
            size="sm"
            label="Удалить группу"
            :data-testid="`modifier-delete-${group.id}`"
            @click="deleteGroupTarget = group"
          />
        </div>
      </fieldset>
    </div>

    <AppModal :open="groupModalOpen" :title="editingGroup ? 'Редактировать группу' : 'Новая группа модификаторов'" @close="closeGroupModal">
      <ModifierGroupEditor :group="editingGroup" :saving="admin.saving.value" @submit="onGroupSubmit" @cancel="closeGroupModal" />
      <p v-if="!editingGroup && !selectedProductId" class="mt-3 text-xs text-ink-3" data-testid="modifier-product-hint">
        Выберите товар в списке слева — группа привязывается к нему.
      </p>
      <p v-if="admin.error.value" class="mt-3 text-sm text-danger" data-testid="admin-error">
        {{ admin.error.value }}
      </p>
    </AppModal>

    <AppModal :open="optionModalOpen" :title="optionTarget.optionId ? 'Редактировать опцию' : 'Новая опция'" @close="closeOptionModal">
      <form class="flex flex-col gap-3" data-testid="option-form" @submit.prevent="onOptionSubmit">
        <AppInput v-model="optionName" label="Название опции" required test-id="option-name" />
        <AppInput v-model="optionPriceInput" label="Наценка, ₽" type="text" inputmode="decimal" test-id="option-price" />
        <label class="flex items-center gap-2 text-sm text-ink-2">
          <input v-model="optionIsDefault" type="checkbox" data-testid="option-default" />
          Выбрана по умолчанию
        </label>
        <div class="flex items-center gap-3 sm:justify-end">
          <AppButton variant="ghost" label="Отмена" data-testid="option-cancel" @click="closeOptionModal" />
          <AppButton
            type="submit"
            :label="optionTarget.optionId ? 'Сохранить' : 'Добавить'"
            :loading="admin.saving.value"
            :disabled="admin.saving.value"
            data-testid="option-submit"
          />
        </div>
        <p v-if="optionError || admin.error.value" class="text-sm text-danger" data-testid="admin-error">
          {{ optionError ?? admin.error.value }}
        </p>
      </form>
    </AppModal>

    <ConfirmDelete
      :open="deleteGroupTarget !== null"
      title="Удалить группу модификаторов?"
      :description="deleteGroupTarget ? `Группа «${deleteGroupTarget.name}» и её опции будут удалены.` : ''"
      :loading="admin.saving.value"
      @confirm="onDeleteGroup"
      @cancel="deleteGroupTarget = null"
    />

    <ConfirmDelete
      :open="deleteOptionTarget !== null"
      title="Убрать опцию?"
      :description="deleteOptionTarget ? `Опция из группы «${groupName(deleteOptionTarget.groupId)}» будет удалена.` : ''"
      :loading="admin.saving.value"
      @confirm="onDeleteOption"
      @cancel="deleteOptionTarget = null"
    />
  </div>
</template>