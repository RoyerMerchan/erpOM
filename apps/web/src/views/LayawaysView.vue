<script setup lang="ts">
import { layawayStatusLabels } from '@max-sport/shared';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Column from 'primevue/column';
import ErpDataTable from '../components/ErpDataTable.vue';
import { onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import LayawayStatus from '../after-sale/LayawayStatus.vue';
import { getLayaways } from '../after-sale/service';
import AppShell from '../components/AppShell.vue';
import PageHeading from '../components/PageHeading.vue';
import TableSearch from '../components/TableSearch.vue';
import { timeLabel } from '../master-data/field-types';
import { usePagedList } from '../master-data/usePagedList';
import { formatMoney } from '../purchasing/form';
import { useSessionStore } from '../stores/session';

const session = useSessionStore();
const { items, page, limit, total, loading, error, load } = usePagedList(getLayaways);
const search = ref('');
const status = ref('');
const overdue = ref(useRoute().query.overdue === 'true');
const filters = ref<Record<string, string>>({});
const applyFilters = () => {
  filters.value = {
    q: search.value.trim(),
    ...(status.value ? { status: status.value } : {}),
    ...(overdue.value ? { overdue: 'true' } : {}),
  };
  void load(filters.value, 1);
};
function clearFilters() {
  search.value = '';
  status.value = '';
  overdue.value = false;
  applyFilters();
}
onMounted(applyFilters);
</script>

<template>
  <AppShell>
    <header class="module-heading">
      <PageHeading title="Apartados" />
      <RouterLink
        v-if="session.can('layaways.create')"
        :to="{ name: 'layaway-new' }"
        class="p-button p-component"
      >
        <i class="pi pi-plus" aria-hidden="true" /> Nuevo apartado
      </RouterLink>
    </header>
    <section class="records-panel sale-responsive-panel" aria-label="Listado de apartados">
      <form
        class="sale-history-filters table-toolbar"
        role="search"
        aria-label="Filtrar apartados"
        @submit.prevent="applyFilters"
      >
        <div class="field sale-history-search">
          <label for="layaway-search">Número, cliente, modelo o SKU</label>
          <TableSearch
            id="layaway-search"
            v-model="search"
            type="search"
            maxlength="120"
            placeholder="Número, cliente, modelo o SKU"
          />
        </div>
        <div class="field">
          <label for="layaway-status">Estado</label>
          <select id="layaway-status" v-model="status" class="sale-native-select">
            <option value="">Todos</option>
            <option v-for="(label, key) in layawayStatusLabels" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </div>
        <label class="activity-check" for="layaway-overdue">
          <Checkbox input-id="layaway-overdue" v-model="overdue" binary />
          <span>Vencidos sin cerrar</span>
        </label>
        <Button type="submit" label="Filtrar" icon="pi pi-filter" variant="outlined" />
        <Button label="Limpiar" type="button" severity="secondary" text @click="clearFilters" />
      </form>
      <ErpDataTable
        class="sale-responsive-table"
        empty-title="Sin apartados para estos filtros"
        :error="error"
        @retry="load(filters)"
        :value="items"
        :loading="loading"
        :rows="limit"
        :first="(page - 1) * limit"
        :total-records="total"
        :paginator="total > 0"
        data-key="id"
        lazy
        scrollable
        :pt="{
          tableContainer: { tabindex: 0, role: 'region', 'aria-label': 'Listado de apartados' },
        }"
        @page="load(filters, $event.page + 1)"
      >
        <Column header="Cliente y apartado">
          <template #body="{ data }">
            <div class="sale-document">
              <RouterLink
                :to="{ name: 'layaway-detail', params: { id: data.id } }"
                :aria-label="'Ver apartado ' + data.number + ' de ' + data.customerName"
                class="inline-action"
                >{{ data.customerName }}</RouterLink
              >
              <small>{{ data.number }} · {{ timeLabel(data.createdAt) }}</small>
              <small v-if="data.expiresAt" class="sale-list-compact"
                >Vence {{ timeLabel(data.expiresAt) }}</small
              >
              <div class="sale-list-compact">
                <LayawayStatus :status="data.status" :overdue="data.overdue" />
              </div>
            </div>
          </template>
        </Column>
        <Column header="Estado" header-class="sale-list-wide" body-class="sale-list-wide">
          <template #body="{ data }">
            <LayawayStatus :status="data.status" :overdue="data.overdue" />
          </template>
        </Column>
        <Column header="Vencimiento" header-class="sale-list-wide" body-class="sale-list-wide">
          <template #body="{ data }">{{
            data.expiresAt ? timeLabel(data.expiresAt) : '—'
          }}</template>
        </Column>
        <Column
          header="Abonado"
          header-class="table-number sale-list-wide"
          body-class="table-number sale-list-wide"
        >
          <template #body="{ data }">{{ formatMoney(data.paidUsd, 'USD') }}</template>
        </Column>
        <Column header="Pendiente" header-class="table-number" body-class="table-number">
          <template #body="{ data }">
            <strong
              class="layaway-list-balance"
              :class="{
                'layaway-balance-open': data.status === 'ACTIVE' && data.balanceUsd !== '0.00',
              }"
            >
              {{ formatMoney(data.balanceUsd, 'USD') }}
            </strong>
            <small class="sale-list-compact sale-list-amount-note"
              >Abonado {{ formatMoney(data.paidUsd, 'USD') }}</small
            >
          </template>
        </Column>
      </ErpDataTable>
    </section>
  </AppShell>
</template>
