<script setup lang="ts">
import Button from 'primevue/button';
import Column from 'primevue/column';
import ErpDataTable from '../components/ErpDataTable.vue';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import { onMounted, ref } from 'vue';
import AppShell from '../components/AppShell.vue';
import PageHeading from '../components/PageHeading.vue';
import TableSearch from '../components/TableSearch.vue';
import SectionLinks from '../components/SectionLinks.vue';
import { timeLabel } from '../master-data/field-types';
import type { FieldValue } from '../master-data/field-types';
import LookupSelect from '../master-data/LookupSelect.vue';
import { usePagedList } from '../master-data/usePagedList';
import { formatMoney } from '../purchasing/form';
import OperatorSelect from '../sales/OperatorSelect.vue';
import { getSales } from '../sales/service';
import { useSessionStore } from '../stores/session';

const session = useSessionStore();
const { items, loading, error, page, total, limit, load } = usePagedList(getSales);
const search = ref('');
const start = ref('');
const end = ref('');
const sellerId = ref<string | null>(null);
const customerId = ref<FieldValue>(null);
const currency = ref<FieldValue>(null);
const filters = ref<Record<string, string>>({});
const filterError = ref('');

function localMidnight(value: string, nextDay = false) {
  const date = new Date(value + 'T00:00:00');
  if (nextDay) date.setDate(date.getDate() + 1);
  return date.toISOString();
}

function applyFilters() {
  filterError.value = '';
  if (start.value && end.value && start.value > end.value) {
    filterError.value = 'La fecha inicial debe ser igual o anterior a la final.';
    return;
  }
  filters.value = {
    q: search.value.trim(),
    ...(start.value ? { from: localMidnight(start.value) } : {}),
    ...(end.value ? { to: localMidnight(end.value, true) } : {}),
    ...(sellerId.value ? { sellerId: sellerId.value } : {}),
    ...(typeof customerId.value === 'string' ? { customerId: customerId.value } : {}),
    ...(typeof currency.value === 'string' ? { currencyCode: currency.value } : {}),
  };
  void load(filters.value, 1);
}
function clearFilters() {
  search.value = '';
  start.value = '';
  end.value = '';
  sellerId.value = null;
  customerId.value = null;
  currency.value = null;
  applyFilters();
}
onMounted(() => void load(filters.value));
</script>

<template>
  <AppShell>
    <header class="module-heading">
      <PageHeading title="Historial de ventas" />
      <RouterLink
        v-if="session.can('sales.create')"
        :to="{ name: 'pos' }"
        class="p-button p-component"
      >
        <i class="pi pi-plus" aria-hidden="true" /> Nueva venta
      </RouterLink>
    </header>
    <SectionLinks />

    <section class="records-panel sale-responsive-panel" aria-label="Ventas registradas">
      <form class="sale-history-filters table-toolbar" role="search" @submit.prevent="applyFilters">
        <div class="field sale-history-search">
          <label for="history-search">Comprobante, cliente, modelo o SKU</label>
          <TableSearch
            id="history-search"
            v-model="search"
            maxlength="120"
            placeholder="Comprobante, cliente, modelo o SKU"
          />
        </div>
        <div class="field">
          <label for="history-from">Desde</label>
          <InputText id="history-from" v-model="start" type="date" fluid />
        </div>
        <div class="field">
          <label for="history-until">Hasta</label>
          <InputText id="history-until" v-model="end" type="date" fluid />
        </div>
        <Button type="submit" label="Filtrar" icon="pi pi-filter" variant="outlined" />
        <Button label="Limpiar" type="button" severity="secondary" text @click="clearFilters" />
        <details class="sale-history-options">
          <summary>
            Más filtros
            <span v-if="filters.currencyCode || filters.sellerId || filters.customerId">
              · Activos</span
            >
          </summary>
          <div class="sale-fields">
            <div class="field">
              <label id="history-currency-label" for="history-currency">Moneda de cobro</label>
              <LookupSelect
                id="history-currency"
                v-model="currency"
                labelled-by="history-currency-label"
                resource="currencies"
                placeholder="Todas"
                clearable
              />
            </div>
            <div v-if="session.can('sales.read.all')" class="field">
              <label id="history-seller-label" for="history-seller">Vendedor</label>
              <OperatorSelect
                id="history-seller"
                v-model="sellerId"
                labelled-by="history-seller-label"
                placeholder="Todos"
              />
            </div>
            <div v-if="session.can('customers.read')" class="field">
              <label id="history-customer-label" for="history-customer">Cliente</label>
              <LookupSelect
                id="history-customer"
                v-model="customerId"
                labelled-by="history-customer-label"
                resource="customers"
                placeholder="Todos"
                clearable
              />
            </div>
          </div>
        </details>
      </form>
      <Message v-if="filterError" severity="error" class="records-message">
        {{ filterError }}
      </Message>

      <ErpDataTable
        class="sale-responsive-table"
        empty-title="Sin ventas para estos filtros"
        :error="error"
        @retry="load(filters)"
        :value="items"
        :loading="loading"
        :rows="limit"
        :total-records="total"
        :first="(page - 1) * limit"
        :paginator="total > 0"
        data-key="id"
        lazy
        scrollable
        :pt="{
          tableContainer: { tabindex: 0, role: 'region', 'aria-label': 'Historial de ventas' },
        }"
        @page="load(filters, $event.page + 1)"
      >
        <Column header="Comprobante y cliente">
          <template #body="{ data }">
            <div class="sale-document">
              <RouterLink
                class="inline-action"
                :to="{ name: 'sale-detail', params: { id: data.id } }"
              >
                {{ data.receiptNumber }}
              </RouterLink>
              <strong>{{ data.customerName }}</strong>
              <small>{{ timeLabel(data.confirmedAt) }}</small>
              <small class="sale-list-compact"
                >{{ data.sellerName }} · {{ data.pairCount }}
                {{ data.pairCount === 1 ? 'par' : 'pares' }}</small
              >
            </div>
          </template>
        </Column>
        <Column
          field="sellerName"
          header="Vendedor"
          header-class="sale-list-wide"
          body-class="sale-list-wide"
        />
        <Column
          field="pairCount"
          header="Pares"
          header-class="table-number sale-list-wide"
          body-class="table-number sale-list-wide"
        />
        <Column header="Venta neta" header-class="table-number" body-class="table-number">
          <template #body="{ data }">
            <strong>{{ formatMoney(data.adjustedTotalUsd ?? data.totalUsd, 'USD') }}</strong>
            <small v-if="session.can('costs.read')" class="sale-list-compact sale-list-amount-note">
              Costo {{ formatMoney(data.adjustedCogsUsd ?? data.cogsUsd, 'USD') }}
            </small>
            <small
              v-if="session.can('costs.read') && session.can('profits.read')"
              class="sale-list-compact sale-list-amount-note"
            >
              Utilidad {{ formatMoney(data.adjustedProfitUsd ?? data.grossProfitUsd, 'USD') }}
            </small>
          </template>
        </Column>
        <Column
          v-if="session.can('costs.read')"
          header="Costo FIFO"
          header-class="table-number sale-list-wide"
          body-class="table-number sale-list-wide"
        >
          <template #body="{ data }">{{
            formatMoney(data.adjustedCogsUsd ?? data.cogsUsd, 'USD')
          }}</template>
        </Column>
        <Column
          v-if="session.can('costs.read') && session.can('profits.read')"
          header="Utilidad bruta"
          header-class="table-number sale-list-wide"
          body-class="table-number sale-list-wide"
        >
          <template #body="{ data }">{{
            formatMoney(data.adjustedProfitUsd ?? data.grossProfitUsd, 'USD')
          }}</template>
        </Column>
      </ErpDataTable>
    </section>
  </AppShell>
</template>
