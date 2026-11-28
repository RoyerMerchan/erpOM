<script setup lang="ts">
import Button from 'primevue/button';
import Tooltip from 'primevue/tooltip';

const vTooltip = Tooltip;
defineProps<{
  label: string;
  icon: string;
  loading?: boolean;
  disabled?: boolean;
}>();
</script>

<template>
  <Button
    v-tooltip.top="{ value: label, showDelay: 250 }"
    class="table-action"
    type="button"
    :icon="'pi ' + icon"
    :aria-label="label"
    :loading
    :disabled
    text
  />
</template>
