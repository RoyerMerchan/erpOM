<script setup lang="ts">
import Paginator from 'primevue/paginator';
import { tablePageReport, tablePaginatorTemplate } from './table-presentation';

defineProps<{ totalRecords: number }>();
</script>

<template>
  <Paginator
    class="erp-paginator"
    :template="tablePaginatorTemplate"
    :current-page-report-template="tablePageReport(totalRecords)"
    :total-records="totalRecords"
    :page-link-size="3"
  />
</template>
