<script setup lang="ts">
import type { FinanceAccount } from '@max-sport/shared';
import Column from 'primevue/column';
import ErpDataTable from '../components/ErpDataTable.vue';
import { formatMoney } from '../purchasing/form';

defineProps<{
  accounts: FinanceAccount[];
  hideLinks?: boolean;
  filters?: Record<string, string>;
}>();
</script>

<template>
  <div class="records-panel finance-balance-table">
    <ErpDataTable
      empty-title="Sin cuentas para estos filtros"
      :value="accounts"
      :table-style="{ minWidth: '45rem' }"
      data-key="id"
      scrollable
      :pt="{ tableContainer: { tabindex: 0, role: 'region', 'aria-label': 'Saldos por cuenta' } }"
    >
      <Column header="Cuenta">
        <template #body="{ data }">
          <div class="finance-table-label">
            <RouterLink
              v-if="!hideLinks"
              class="inline-action"
              :to="{ name: 'finance-movements', query: { ...filters, accountId: data.id } }"
              >{{ data.name }}</RouterLink
            >
            <strong v-else>{{ data.name }}</strong>
            <span
              >{{ data.currencyCode }}<template v-if="!data.active"> · Archivada</template></span
            >
          </div>
        </template>
      </Column>
      <Column header="Saldo inicial" header-class="table-number" body-class="table-number"
        ><template #body="{ data }">{{
          formatMoney(data.openingOriginal, data.currencyCode)
        }}</template></Column
      >
      <Column header="Entradas" header-class="table-number" body-class="table-number"
        ><template #body="{ data }">{{
          formatMoney(data.incomingOriginal, data.currencyCode)
        }}</template></Column
      >
      <Column header="Salidas" header-class="table-number" body-class="table-number"
        ><template #body="{ data }">{{
          formatMoney(data.outgoingOriginal, data.currencyCode)
        }}</template></Column
      >
      <Column header="Saldo al corte" header-class="table-number" body-class="table-number"
        ><template #body="{ data }"
          ><strong>{{ formatMoney(data.closingOriginal, data.currencyCode) }}</strong></template
        ></Column
      >
      <Column header="Valor histórico USD"
        ><template #body="{ data }">{{ formatMoney(data.closingUsd, 'USD') }}</template></Column
      >
    </ErpDataTable>
  </div>
</template>
