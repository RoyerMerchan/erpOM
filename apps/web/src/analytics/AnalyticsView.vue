<script setup lang="ts">
import { analyticsSection, analyticsSectionLabels, analyticsSectionsFor } from '@max-sport/shared';
import type { AnalyticsResponse, AnalyticsSection } from '@max-sport/shared';
import Button from 'primevue/button';
import Message from 'primevue/message';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import AppShell from '../components/AppShell.vue';
import PageHeading from '../components/PageHeading.vue';
import { reportHelp } from '../page-help';
import { failureMessage } from '../purchasing/form';
import { useSessionStore } from '../stores/session';
import DashboardOverview from './DashboardOverview.vue';
import { formatValue, reportCards, reportDraft, reportParams } from './form';
import ReportChart from './ReportChart.vue';
import ReportFilters from './ReportFilters.vue';
import ReportMetrics from './ReportMetrics.vue';
import ReportTable from './ReportTable.vue';
import { downloadReport, getAnalytics } from './service';
import './dashboard.css';

const props = defineProps<{ dashboard?: boolean }>();
const session = useSessionStore();
const route = useRoute();
const allowed = computed(() => analyticsSectionsFor(session.user?.permissions ?? []));
const requested = analyticsSection.safeParse(route.query.section);
const section = ref<AnalyticsSection | undefined>(
  props.dashboard
    ? undefined
    : requested.success && allowed.value.includes(requested.data)
      ? requested.data
      : allowed.value[0],
);
const draft = ref(reportDraft(route.query));
const result = ref<AnalyticsResponse>();
const filters = ref<Record<string, string>>({});
const loading = ref(false);
const exporting = ref<'CSV' | 'XLSX' | 'PDF'>();
const error = ref('');
const exportError = ref('');
let revision = 0;
const timezone = computed(() => result.value?.window.timezone ?? 'America/Caracas');
const titles = analyticsSectionLabels;
const period = computed(() => {
  if (!result.value) return;
  const date = (value: string) => formatValue(value, 'DATE', timezone.value);
  const range = ({ startDate, endDate }: AnalyticsResponse['window']) =>
    date(startDate) + (startDate === endDate ? '' : ' a ' + date(endDate));
  const { window, comparison } = result.value;
  return { current: range(window), previous: range(comparison) };
});

async function refresh() {
  const current = ++revision;
  const input = reportParams(draft.value, section.value);
  loading.value = true;
  error.value = '';
  exportError.value = '';
  try {
    const data = await getAnalytics(input);
    if (current !== revision) return;
    result.value = data;
    filters.value = input;
  } catch (failure) {
    if (current !== revision) return;
    result.value = undefined;
    error.value = failureMessage(failure, 'No se pudo cargar el informe.');
  } finally {
    if (current === revision) loading.value = false;
  }
}
function clear() {
  draft.value = reportDraft();
  void refresh();
}
function show(tab: AnalyticsSection) {
  if (section.value === tab) return;
  section.value = tab;
  result.value = undefined;
  void refresh();
}
async function exportFile(format: 'CSV' | 'XLSX' | 'PDF') {
  if (!result.value || !section.value || exporting.value) return;
  exporting.value = format;
  exportError.value = '';
  try {
    await downloadReport(filters.value, format);
  } catch (failure) {
    exportError.value = failureMessage(failure, 'No se pudo exportar el reporte.');
  } finally {
    exporting.value = undefined;
  }
}
onMounted(() => void refresh());
onBeforeUnmount(() => {
  revision++;
});
</script>

<template>
  <AppShell>
    <div :class="dashboard ? 'dashboard' : 'analytics-reports'">
      <header class="module-heading analytics-heading" :class="{ 'dashboard-heading': dashboard }">
        <div>
          <PageHeading
            :title="dashboard ? 'Resumen de operaciones' : 'Reportes'"
            :topic="section ? 'el reporte de ' + titles[section].toLowerCase() : undefined"
            :help="section ? reportHelp[section] : undefined"
          />
          <p v-if="dashboard" class="dashboard-description">
            Consulta los indicadores y la actividad del período.
          </p>
          <dl v-if="period" class="analytics-periods">
            <div>
              <dt>Período actual</dt>
              <dd>{{ period.current }}</dd>
            </div>
            <div>
              <dt>Período anterior</dt>
              <dd>{{ period.previous }}</dd>
            </div>
            <div>
              <dt>Zona horaria</dt>
              <dd>{{ timezone }}</dd>
            </div>
          </dl>
        </div>
        <RouterLink
          v-if="dashboard"
          class="p-button p-component dashboard-reports-link"
          :to="{ name: 'reports', query: filters }"
        >
          Ver reportes <i class="pi pi-arrow-up-right" aria-hidden="true" />
        </RouterLink>
        <div
          v-else-if="session.can('analytics.export')"
          class="analytics-exports"
          role="group"
          aria-label="Exportar informe"
        >
          <Button
            v-for="format in ['CSV', 'XLSX', 'PDF'] as const"
            :key="format"
            type="button"
            :label="format"
            :aria-label="'Descargar ' + format"
            icon="pi pi-download"
            size="small"
            severity="secondary"
            outlined
            :disabled="!result || loading || !!exporting"
            :loading="exporting === format"
            @click="exportFile(format)"
          />
        </div>
      </header>

      <nav v-if="!dashboard" class="analytics-tabs" aria-label="Tipos de reporte">
        <Button
          v-for="tab in allowed"
          :key="tab"
          type="button"
          :label="titles[tab]"
          size="small"
          :variant="section === tab ? undefined : 'text'"
          :aria-pressed="section === tab"
          @click="show(tab)"
        />
      </nav>
      <ReportFilters
        v-model="draft"
        :section
        :busy="loading"
        compact
        @apply="refresh"
        @clear="clear"
      />
      <Message v-if="error || exportError" severity="error" class="activity-message">
        {{ error || exportError }}
        <button v-if="error" type="button" class="inline-action" @click="refresh">
          Reintentar
        </button>
      </Message>
      <p v-if="loading && !result" class="analytics-status sale-panel" role="status">
        <i class="pi pi-spin pi-spinner" aria-hidden="true" /> Cargando datos…
      </p>
      <div v-if="result" class="analytics-content" :aria-busy="loading">
        <DashboardOverview v-if="dashboard" :sections="result.sections" :filters :timezone />
        <template v-else>
          <section v-for="block in result.sections" :key="block.section" class="analytics-content">
            <ReportMetrics
              class="analytics-report-cards"
              :metrics="reportCards(block)"
              :timezone
              hide-comparison
            />
            <details class="sale-panel analytics-report-details">
              <summary>Ver desglose</summary>
              <p
                v-if="block.section === 'SALES' || block.section === 'RETURNS'"
                class="sale-muted analytics-scope"
              >
                Las ventas se reconocen en su fecha de confirmación y las rectificaciones en su
                fecha de registro. El filtro de cuenta, moneda o método selecciona los comprobantes
                asociados.
              </p>
              <p v-else-if="block.section === 'CASH'" class="sale-muted analytics-scope">
                Los importes de caja se agrupan por fecha de movimiento, cuenta y moneda.
              </p>
              <p
                v-else-if="['STOCK', 'PURCHASES', 'LAYAWAYS'].includes(block.section)"
                class="sale-muted analytics-scope"
              >
                Las existencias, los estados y los saldos pendientes corresponden al momento de la
                consulta.
              </p>
              <ReportMetrics :metrics="block.metrics" :timezone compact />
              <ReportTable v-for="table in block.tables" :key="table.id" :table :timezone />
            </details>
            <ReportChart v-if="block.trend" :trend="block.trend" :timezone />
          </section>
        </template>
      </div>
    </div>
  </AppShell>
</template>
