<script setup lang="ts">
import { paymentStatusLabels, purchaseStatusLabels } from '@max-sport/shared';
import type { PurchaseSummary } from '@max-sport/shared';
import Button from 'primevue/button';
import Column from 'primevue/column';
import ErpDataTable from '../components/ErpDataTable.vue';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import { onMounted, ref } from 'vue';
import AppShell from '../components/AppShell.vue';
import PageHeading from '../components/PageHeading.vue';
import TableSearch from '../components/TableSearch.vue';
import SectionLinks from '../components/SectionLinks.vue';
import { inputCurrencyLabel, timeLabel } from '../master-data/field-types';
import { usePagedList } from '../master-data/usePagedList';
import { formatMoney } from '../purchasing/form';
import { getPurchases } from '../purchasing/service';
import { useSessionStore } from '../stores/session';

const props = defineProps<{ payables?: boolean }>();
const session = useSessionStore();
const search = ref('');
const applied = ref('');
const status = ref('');
const statuses = [
  { value: '', label: 'Todos los estados' },
  ...Object.entries(purchaseStatusLabels).map(([value, label]) => ({ value, label })),
];
const list = usePagedList((query) => getPurchases(query, Boolean(props.payables)));
const { items, loading, error, page, total, limit } = list;
const purchaseLabel = (row: PurchaseSummary) =>
  'Ver compra de ' +
  row.supplierName +
  (row.reference ? ', ' + row.reference : ', ' + timeLabel(row.documentAt));
const paymentLabel = (row: PurchaseSummary) =>
  row.paymentStatus ? paymentStatusLabels[row.paymentStatus] : '';

function load(value = page.value) {
  return list.load({ q: applied.value, ...(status.value ? { status: status.value } : {}) }, value);
}
function applySearch() {
  applied.value = search.value;
  void load(1);
}

function clearFilters() {
  search.value = '';
  status.value = '';
  applySearch();
}
onMounted(() => void load());
</script>

<template>
  <AppShell>
    <header class="module-heading">
      <div>
        <PageHeading :title="payables ? 'Cuentas por pagar' : 'Compras'" />
        <p v-if="!payables">Entradas de mercancía y pagos a proveedores.</p>
      </div>
      <RouterLink
        v-if="!payables && session.can('purchases.create') && session.can('costs.read')"
        :to="{ name: 'inventory-add', query: { desde: 'compras' } }"
        class="p-button p-component"
        ><i class="pi pi-plus" aria-hidden="true" /> Agregar existencia</RouterLink
      >
    </header>
    <SectionLinks />
    <section
      class="records-panel"
      :aria-label="payables ? 'Compras por pagar' : 'Listado de compras'"
    >
      <form class="records-toolbar table-toolbar" role="search" @submit.prevent="applySearch">
        <div class="records-search">
          <TableSearch
            v-model="search"
            placeholder="Buscar proveedor o referencia"
            aria-label="Buscar proveedor o referencia"
            maxlength="120"
          />
          <Button type="submit" label="Buscar" severity="secondary" outlined />
        </div>
        <Select
          v-if="!payables"
          v-model="status"
          :options="statuses"
          option-label="label"
          option-value="value"
          placeholder="Todos los estados"
          aria-label="Estado de compra"
          @update:model-value="load(1)"
        />
        <Button label="Limpiar" type="button" severity="secondary" text @click="clearFilters" />
      </form>
      <ErpDataTable
        class="purchase-list-table"
        empty-title="Sin compras para estos filtros"
        :error="error"
        @retry="load()"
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
          tableContainer: { tabindex: 0, role: 'region', 'aria-label': 'Tabla de compras' },
        }"
        @page="load($event.page + 1)"
      >
        <Column header="Proveedor y documento">
          <template #body="{ data }">
            <div class="product-cell">
              <RouterLink
                class="inline-action"
                :aria-label="purchaseLabel(data)"
                :to="{ name: 'purchase-detail', params: { id: data.id } }"
                >{{ data.supplierName }}</RouterLink
              >
              <small>
                <template v-if="data.reference">{{ data.reference }} · </template
                >{{ timeLabel(data.documentAt) }}
              </small>
              <small class="purchase-list-mobile">
                {{ data.pairCount }} {{ data.pairCount === 1 ? 'par' : 'pares' }} ·
                {{ inputCurrencyLabel(data.currencyCode) }}
              </small>
              <small v-if="!payables || data.paymentStatus" class="purchase-list-mobile">
                <template v-if="!payables">
                  {{ purchaseStatusLabels[data.status as keyof typeof purchaseStatusLabels] }}
                  <template v-if="data.paymentStatus"> · </template>
                </template>
                {{ paymentLabel(data) }}
              </small>
            </div>
          </template>
        </Column>
        <Column
          header="Moneda"
          header-class="purchase-list-desktop"
          body-class="purchase-list-desktop"
        >
          <template #body="{ data }">{{ inputCurrencyLabel(data.currencyCode) }}</template>
        </Column>
        <Column
          field="pairCount"
          header="Pares"
          header-class="table-number purchase-list-desktop"
          body-class="table-number purchase-list-desktop"
        />
        <Column
          header="Estado"
          header-class="purchase-list-desktop"
          body-class="purchase-list-desktop"
        >
          <template #body="{ data }">
            <Tag
              v-if="!payables"
              class="table-status"
              :severity="data.status === 'CONFIRMED' ? 'success' : 'secondary'"
              :value="purchaseStatusLabels[data.status as keyof typeof purchaseStatusLabels]"
            />
            <small class="purchase-payment-state" v-if="data.paymentStatus">
              {{ paymentLabel(data) }}
            </small>
          </template>
        </Column>
        <Column
          v-if="session.can('costs.read')"
          :header="payables ? 'Saldo pendiente' : 'Costo total'"
          header-class="table-number"
          body-class="table-number"
        >
          <template #body="{ data }">
            <strong v-if="payables">{{ formatMoney(data.financial?.balanceUsd, 'USD') }}</strong>
            <strong v-else>{{
              formatMoney(data.financial?.totalOriginal, inputCurrencyLabel(data.currencyCode))
            }}</strong>
            <small
              v-if="data.currencyCode !== 'USD' && data.financial"
              class="purchase-money-secondary"
            >
              {{
                payables
                  ? formatMoney(
                      data.financial.balanceOriginal,
                      inputCurrencyLabel(data.currencyCode),
                    )
                  : formatMoney(data.financial.totalUsd, 'USD')
              }}
            </small>
            <small
              v-if="!payables && data.financial?.balanceUsd != null"
              class="purchase-list-mobile purchase-money-secondary"
            >
              Saldo {{ formatMoney(data.financial.balanceUsd, 'USD') }}
            </small>
          </template>
        </Column>
        <Column
          v-if="session.can('costs.read') && !payables"
          header="Saldo USD"
          header-class="table-number purchase-list-desktop"
          body-class="table-number purchase-list-desktop"
        >
          <template #body="{ data }">{{ formatMoney(data.financial?.balanceUsd, 'USD') }}</template>
        </Column>
      </ErpDataTable>
    </section>
  </AppShell>
</template>
