<script setup lang="ts">
import Button from 'primevue/button';
import Column from 'primevue/column';
import ErpDataTable from '../components/ErpDataTable.vue';
import { onMounted, ref } from 'vue';
import AppShell from '../components/AppShell.vue';
import PageHeading from '../components/PageHeading.vue';
import TableSearch from '../components/TableSearch.vue';
import SectionLinks from '../components/SectionLinks.vue';
import { financeMoment } from '../finance/form';
import { getFinanceDebts } from '../finance/service';
import { usePagedList } from '../master-data/usePagedList';
import { formatMoney } from '../purchasing/form';
import { useSessionStore } from '../stores/session';

const props = defineProps<{ payables?: boolean }>();
const session = useSessionStore();
const q = ref('');
const applied = ref('');
const pending = ref<string>();
let version = 0;
const { items, page, limit, total, loading, error, load } = usePagedList(async (params) => {
  const current = ++version;
  pending.value = undefined;
  const result = await getFinanceDebts(params, !!props.payables);
  if (current === version) pending.value = result.balanceUsd;
  return result;
});
const request = (next = 1) => load({ q: applied.value }, next);
function search() {
  applied.value = q.value.trim();
  void request();
}
const moment = (value: string) => financeMoment(value, session.shop?.timezone ?? 'America/Caracas');
function clearFilters() {
  q.value = '';
  search();
}
onMounted(() => void request());
</script>

<template>
  <AppShell>
    <header class="module-heading">
      <div>
        <PageHeading :title="payables ? 'Cuentas por pagar' : 'Cuentas por cobrar'" />
        <p>
          {{
            payables
              ? 'Compras recibidas con saldo a proveedor.'
              : 'Saldos pendientes de apartados abiertos.'
          }}
        </p>
      </div>
    </header>
    <SectionLinks />
    <dl
      v-if="pending !== undefined && !error"
      class="finance-kpis finance-debt-kpi"
      aria-live="polite"
    >
      <div data-tone="net">
        <dt>Saldo pendiente {{ applied ? 'de la búsqueda' : 'total' }}</dt>
        <dd>{{ formatMoney(pending, 'USD') }}</dd>
      </div>
    </dl>
    <section class="records-panel sale-responsive-panel" aria-label="Documentos con saldo">
      <form class="records-toolbar table-toolbar" role="search" @submit.prevent="search">
        <div class="records-search">
          <TableSearch
            v-model="q"
            :placeholder="payables ? 'Proveedor o referencia' : 'Cliente o apartado'"
            :aria-label="payables ? 'Buscar proveedor o referencia' : 'Buscar cliente o apartado'"
            maxlength="120"
          />
          <Button type="submit" label="Buscar" variant="outlined" />
        </div>
        <Button label="Limpiar" type="button" severity="secondary" text @click="clearFilters" />
      </form>
      <ErpDataTable
        class="sale-responsive-table"
        empty-title="Sin documentos con saldo"
        :error="error"
        @retry="request(page)"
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
          tableContainer: { tabindex: 0, role: 'region', 'aria-label': 'Documentos con saldo' },
        }"
        @page="request($event.page + 1)"
      >
        <Column header="Documento"
          ><template #body="{ data }">
            <div class="sale-document">
              <RouterLink
                class="inline-action"
                :to="{
                  name: payables ? 'purchase-detail' : 'layaway-detail',
                  params: { id: data.id },
                }"
                >{{ data.number }}</RouterLink
              >
              <strong class="sale-list-compact">{{ data.partyName }}</strong>
              <small class="sale-list-compact">{{ moment(data.occurredAt) }}</small>
              <small v-if="!payables && data.dueAt" class="sale-list-compact"
                >Vence {{ moment(data.dueAt) }}</small
              >
              <small v-if="!payables && data.overdue" class="sale-list-compact activity-overdue"
                >Vencido</small
              >
            </div>
          </template></Column
        >
        <Column
          field="partyName"
          :header="payables ? 'Proveedor' : 'Cliente'"
          header-class="sale-list-wide"
          body-class="sale-list-wide"
        />
        <Column header="Fecha" header-class="sale-list-wide" body-class="sale-list-wide"
          ><template #body="{ data }">{{ moment(data.occurredAt) }}</template></Column
        >
        <Column
          v-if="!payables"
          header="Vencimiento"
          header-class="sale-list-wide"
          body-class="sale-list-wide"
          ><template #body="{ data }">
            {{ data.dueAt ? moment(data.dueAt) : '—'
            }}<strong v-if="data.overdue" class="activity-overdue">Vencido</strong>
          </template></Column
        >
        <Column
          header="Total"
          header-class="table-number sale-list-wide"
          body-class="table-number sale-list-wide"
          ><template #body="{ data }">{{ formatMoney(data.totalUsd, 'USD') }}</template></Column
        >
        <Column
          header="Pagado"
          header-class="table-number sale-list-wide"
          body-class="table-number sale-list-wide"
          ><template #body="{ data }">{{ formatMoney(data.paidUsd, 'USD') }}</template></Column
        >
        <Column header="Saldo por liquidar" header-class="table-number" body-class="table-number"
          ><template #body="{ data }">
            <strong>{{ formatMoney(data.balanceUsd, 'USD') }}</strong>
            <small class="sale-list-compact sale-list-amount-note"
              >Total {{ formatMoney(data.totalUsd, 'USD') }}</small
            >
            <small class="sale-list-compact sale-list-amount-note"
              >Pagado {{ formatMoney(data.paidUsd, 'USD') }}</small
            >
          </template></Column
        >
      </ErpDataTable>
    </section>
  </AppShell>
</template>
