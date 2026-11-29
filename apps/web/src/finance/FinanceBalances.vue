<script setup lang="ts">
import type { FinanceAccount } from '@max-sport/shared';
import Column from 'primevue/column';
import ErpDataTable from '../components/ErpDataTable.vue';
import { inputCurrencyLabel } from '../master-data/field-types';
import { formatMoney } from '../purchasing/form';

defineProps<{
  accounts: FinanceAccount[];
  hideLinks?: boolean;
  filters?: Record<string, string>;
}>();
</script>

<template>
  <div class="records-panel finance-balance-table sale-responsive-panel">
    <ErpDataTable
      class="sale-responsive-table"
      empty-title="Sin cuentas para estos filtros"
      :value="accounts"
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
              >{{ inputCurrencyLabel(data.currencyCode)
              }}<template v-if="!data.active"> · Archivada</template></span
            >
            <div class="sale-list-compact finance-balance-activity">
              <span
                >Inicial
                {{ formatMoney(data.openingOriginal, inputCurrencyLabel(data.currencyCode)) }}</span
              >
              <span
                >Entradas
                {{
                  formatMoney(data.incomingOriginal, inputCurrencyLabel(data.currencyCode))
                }}</span
              >
              <span
                >Salidas
                {{
                  formatMoney(data.outgoingOriginal, inputCurrencyLabel(data.currencyCode))
                }}</span
              >
            </div>
          </div>
        </template>
      </Column>
      <Column
        header="Saldo inicial"
        header-class="table-number sale-list-wide"
        body-class="table-number sale-list-wide"
        ><template #body="{ data }">{{
          formatMoney(data.openingOriginal, inputCurrencyLabel(data.currencyCode))
        }}</template></Column
      >
      <Column
        header="Entradas"
        header-class="table-number sale-list-wide"
        body-class="table-number sale-list-wide"
        ><template #body="{ data }">{{
          formatMoney(data.incomingOriginal, inputCurrencyLabel(data.currencyCode))
        }}</template></Column
      >
      <Column
        header="Salidas"
        header-class="table-number sale-list-wide"
        body-class="table-number sale-list-wide"
        ><template #body="{ data }">{{
          formatMoney(data.outgoingOriginal, inputCurrencyLabel(data.currencyCode))
        }}</template></Column
      >
      <Column header="Saldo al corte" header-class="table-number" body-class="table-number"
        ><template #body="{ data }">
          <strong>{{
            formatMoney(data.closingOriginal, inputCurrencyLabel(data.currencyCode))
          }}</strong>
          <small v-if="data.currencyCode !== 'USD'" class="sale-list-compact sale-list-amount-note">
            Histórico {{ formatMoney(data.closingUsd, 'USD') }}
          </small>
        </template></Column
      >
      <Column
        header="Valor histórico USD"
        header-class="table-number sale-list-wide"
        body-class="table-number sale-list-wide"
        ><template #body="{ data }">{{ formatMoney(data.closingUsd, 'USD') }}</template></Column
      >
    </ErpDataTable>
  </div>
</template>
