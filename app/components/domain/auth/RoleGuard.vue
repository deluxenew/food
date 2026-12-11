<template>
  <slot v-if="allowed" />
  <div v-else class="rounded-card border border-dashed border-line p-6 text-center text-sm text-ink-3">
    Недостаточно прав для просмотра этого блока.
  </div>
</template>

<script setup lang="ts">
import { usePermissions } from '../../../composables/usePermissions';
import type { UserRole } from '../../../types/domains/auth';

const props = defineProps<{
  roles: UserRole[];
}>();

const permissions = usePermissions();
const allowed = computed(() => permissions.allowedFor(props.roles));
</script>