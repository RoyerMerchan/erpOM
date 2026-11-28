<script setup lang="ts">
import { layawayStatusLabels } from '@max-sport/shared';
import type { LayawayDetail } from '@max-sport/shared';
import Tag from 'primevue/tag';

defineProps<{ status: LayawayDetail['status']; overdue?: boolean }>();

const severities = {
  ACTIVE: 'info',
  PAID: 'success',
  DELIVERED: 'success',
  CANCELLED: 'secondary',
  EXPIRED: 'warn',
} as const;
</script>

<template>
  <div class="layaway-status">
    <Tag class="table-status" :value="layawayStatusLabels[status]" :severity="severities[status]" />
    <Tag v-if="overdue" class="table-status" value="Vencido" severity="warn" />
  </div>
</template>
