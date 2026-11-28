<script setup lang="ts">
import DataTable from 'primevue/datatable';
import TableState from './TableState.vue';
import { tablePageReport, tablePaginatorTemplate } from './table-presentation';

defineOptions({ inheritAttrs: false });
defineProps<{
  loading?: boolean;
  error?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  totalRecords?: number;
}>();
const emit = defineEmits<{ retry: [] }>();
</script>

<template>
  <DataTable
    class="erp-data-table"
    :paginator-template="tablePaginatorTemplate"
    :current-page-report-template="tablePageReport(totalRecords)"
    :total-records="totalRecords"
    :page-link-size="3"
    :pt="{ tableContainer: { tabindex: 0, role: 'region', 'aria-label': 'Desplazar tabla' } }"
    v-bind="$attrs"
    :loading="loading && Array.isArray($attrs.value) && $attrs.value.length > 0"
    :aria-busy="loading"
  >
    <template #empty>
      <TableState
        :loading
        :error
        :empty-title
        :empty-description
        :retry="Boolean(error)"
        @retry="emit('retry')"
      />
    </template>
    <slot />
  </DataTable>
</template>
