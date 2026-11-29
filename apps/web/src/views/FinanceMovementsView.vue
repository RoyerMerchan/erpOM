<script setup lang="ts">
import { financeLedgerFilterLabels, financeReportQuery } from '@max-sport/shared';
import type { FinanceLedgerQuery, FinanceLedgerRow, FinanceWindow } from '@max-sport/shared';
import Button from 'primevue/button';
import Column from 'primevue/column';
import ErpDataTable from '../components/ErpDataTable.vue';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppShell from '../components/AppShell.vue';
import PageHeading from '../components/PageHeading.vue';
import TableSearch from '../components/TableSearch.vue';
import SectionLinks from '../components/SectionLinks.vue';
import FinanceCategoryManager from '../finance/FinanceCategoryManager.vue';
import FinanceCategorySelect from '../finance/FinanceCategorySelect.vue';
import FinanceFilters from '../finance/FinanceFilters.vue';
import {
  filterParams,
  financeDay,
  financeFiltersDraft,
  financeMoment,
  movementLabel,
  sourceRoute,
} from '../finance/form';
import { getFinanceLedger } from '../finance/service';
import { inputCurrencyLabel } from '../master-data/field-types';
import { usePagedList } from '../master-data/usePagedList';
import { formatMoney } from '../purchasing/form';
import { useSessionStore } from '../stores/session';

const props = defineProps<{ view: 'all' | 'manual' | 'expenses' }>();
const session = useSessionStore();
const route = useRoute();
const initial = financeReportQuery.safeParse(route.query);
const draft = ref(financeFiltersDraft());
if (initial.success)
  Object.assign(
    draft.value,
    Object.fromEntries(Object.entries(initial.data).filter(([, value]) => value != null)),
  );
const filter = ref<FinanceLedgerQuery['filter']>();
const category = ref<string | null>(null);
const q = ref('');
const managing = ref(false);
const categoryRevision = ref(0);
const applied = ref<Record<string, string>>({});
const window = ref<FinanceWindow>();
let revision = 0;
const { items, total, limit, page, error, loading, load } = usePagedList<FinanceLedgerRow>(
  async (query) => {
    const current = ++revision;
    const result = await getFinanceLedger(query);
    if (revision === current) window.value = result.window;
    return result;
  },
);
const heading = computed(
  () => ({ all: 'Movimientos', manual: 'Ingresos y egresos', expenses: 'Gastos' })[props.view],
);
const options = computed(() =>
  Object.entries(financeLedgerFilterLabels).filter(([key]) =>
    props.view === 'all'
      ? key !== 'MANUAL'
      : ['EXPENSE', 'OTHER_INCOME', 'TRANSFER', 'ADJUSTMENT'].includes(key),
  ),
);
const titleDate = computed(() => {
  const current = window.value;
  if (!current) return '';
  return (
    (current.startDate === current.endDate
      ? financeDay(current.startDate)
      : financeDay(current.startDate) + ' – ' + financeDay(current.endDate)) +
    ' · ' +
    current.timezone
  );
});
function apply() {
  const filteredKind =
    props.view === 'expenses'
      ? 'EXPENSE'
      : filter.value || (props.view === 'manual' ? 'MANUAL' : undefined);
  applied.value = {
    ...filterParams(draft.value),
    q: q.value.trim(),
    ...(filteredKind ? { filter: filteredKind } : {}),
    ...(props.view === 'expenses' && category.value ? { categoryId: category.value } : {}),
  };
  void load(applied.value, 1);
}
function clearFilters() {
  draft.value = financeFiltersDraft();
  filter.value = undefined;
  category.value = null;
  q.value = '';
  apply();
}
onMounted(apply);
watch(managing, (visible) => {
  if (!visible) categoryRevision.value++;
});
</script>

<template>
  <AppShell>
    <header class="module-heading">
      <div>
        <PageHeading :title="heading" />
        <p v-if="view === 'all'">Consulta el dinero que entró o salió de tus cuentas.</p>
        <p v-if="titleDate">{{ titleDate }}</p>
      </div>
      <div class="sale-actions">
        <Button
          v-if="view === 'expenses' && session.can('finance.categories.manage')"
          type="button"
          label="Categorías"
          icon="pi pi-tag"
          variant="outlined"
          @click="managing = true"
        />
        <RouterLink
          v-if="session.can('finance.post')"
          class="p-button p-component"
          :to="{ name: 'finance-new', query: view === 'expenses' ? { kind: 'EXPENSE' } : {} }"
        >
          <i class="pi pi-plus" aria-hidden="true" />
          {{ view === 'expenses' ? 'Registrar gasto' : 'Registrar movimiento' }}
        </RouterLink>
      </div>
    </header>
    <SectionLinks />

    <section class="records-panel sale-responsive-panel" aria-label="Registro de movimientos">
      <form class="finance-filter table-toolbar" role="search" @submit.prevent="apply">
        <FinanceFilters v-model="draft" dates-only />
        <div class="field">
          <label for="journal-q">Referencia, concepto o cuenta</label>
          <TableSearch
            id="journal-q"
            v-model="q"
            maxlength="120"
            placeholder="Referencia, concepto o cuenta"
          />
        </div>
        <details
          class="finance-filter-extra"
          :open="Boolean(initial.success && (initial.data.accountId || initial.data.currencyCode))"
        >
          <summary>Más filtros</summary>
          <FinanceFilters v-model="draft" accounts-only />
          <div class="finance-fields">
            <div v-if="view !== 'expenses'" class="field">
              <label for="journal-kind">Tipo de movimiento</label>
              <select id="journal-kind" v-model="filter" class="sale-native-select">
                <option :value="undefined">Todos</option>
                <option v-for="[value, label] in options" :key="value" :value="value">
                  {{ label }}
                </option>
              </select>
            </div>
            <div v-else class="field">
              <label id="journal-category-label" for="journal-category">Categoría de gasto</label>
              <FinanceCategorySelect
                :key="categoryRevision"
                id="journal-category"
                labelled-by="journal-category-label"
                v-model="category"
                include-archived
                clearable
              />
            </div>
          </div>
        </details>
        <Button
          type="submit"
          label="Filtrar"
          icon="pi pi-filter"
          variant="outlined"
          :loading="loading"
        />
        <Button label="Limpiar" type="button" severity="secondary" text @click="clearFilters" />
      </form>

      <p class="finance-table-note">
        USD histórico es el equivalente en dólares con la tasa guardada al registrar el movimiento.
      </p>
      <ErpDataTable
        class="sale-responsive-table"
        empty-title="Sin movimientos para estos filtros"
        :error="error"
        @retry="load(applied, page)"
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
          tableContainer: { tabindex: 0, role: 'region', 'aria-label': 'Movimientos de cuentas' },
        }"
        @page="load(applied, $event.page + 1)"
      >
        <Column
          header="Fecha y responsable"
          header-class="sale-list-wide"
          body-class="sale-list-wide"
          ><template #body="{ data }">
            <div class="finance-table-label">
              {{ financeMoment(data.occurredAt, window?.timezone ?? 'America/Caracas')
              }}<span>{{ data.actorName }}</span>
            </div>
          </template></Column
        >
        <Column header="Tipo y referencia"
          ><template #body="{ data }">
            <div class="finance-table-label">
              <RouterLink :to="sourceRoute(data)" class="inline-action">{{
                movementLabel(data)
              }}</RouterLink>
              <span v-if="data.categoryName">{{ data.categoryName }}</span>
              <span v-if="data.reference || data.description">{{
                data.reference || data.description
              }}</span>
              <small class="sale-list-compact">
                {{ data.accountName }} ·
                {{ financeMoment(data.occurredAt, window?.timezone ?? 'America/Caracas') }}
              </small>
              <small class="sale-list-compact">{{ data.actorName }}</small>
            </div>
          </template></Column
        >
        <Column
          field="accountName"
          header="Cuenta"
          header-class="sale-list-wide"
          body-class="sale-list-wide"
        />
        <Column header="Importe original" header-class="table-number" body-class="table-number"
          ><template #body="{ data }">
            <strong :class="data.direction === 'IN' ? 'finance-in' : 'finance-out'"
              >{{ data.direction === 'IN' ? '+' : '−'
              }}{{
                formatMoney(data.amountOriginal, inputCurrencyLabel(data.currencyCode))
              }}</strong
            >
            <small
              v-if="data.currencyCode !== 'USD'"
              class="sale-list-compact sale-list-amount-note"
            >
              {{ data.direction === 'IN' ? '+' : '−' }}{{ formatMoney(data.amountUsd, 'USD') }}
            </small>
            <small
              v-if="data.currencyCode !== 'USD'"
              class="sale-list-compact sale-list-amount-note"
            >
              1 USD = {{ formatMoney(data.unitsPerUsd, inputCurrencyLabel(data.currencyCode)) }}
            </small>
          </template></Column
        >
        <Column
          header="Tasa por USD"
          header-class="table-number sale-list-wide"
          body-class="table-number sale-list-wide"
          ><template #body="{ data }">{{
            formatMoney(data.unitsPerUsd, inputCurrencyLabel(data.currencyCode))
          }}</template></Column
        >
        <Column
          header="USD histórico"
          header-class="table-number sale-list-wide"
          body-class="table-number sale-list-wide"
          ><template #body="{ data }"
            >{{ data.direction === 'IN' ? '+' : '−'
            }}{{ formatMoney(data.amountUsd, 'USD') }}</template
          ></Column
        >
      </ErpDataTable>
    </section>
    <FinanceCategoryManager v-if="session.can('finance.categories.manage')" v-model="managing" />
  </AppShell>
</template>
