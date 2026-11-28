<script setup lang="ts">
import { analyticsSectionLabels } from '@max-sport/shared';
import type { AnalyticsBlock } from '@max-sport/shared';
import { computed } from 'vue';
import {
  dashboardDetailMetricIds,
  dashboardMetrics,
  dashboardTableIds,
  overviewMetricIds,
} from './form';
import ReportChart from './ReportChart.vue';
import ReportMetrics from './ReportMetrics.vue';
import ReportTable from './ReportTable.vue';

const props = defineProps<{
  sections: AnalyticsBlock[];
  filters: Record<string, string>;
  timezone: string;
}>();

const activityIds = ['recent-sales', 'models', 'stock-alerts'];
const metrics = computed(() => dashboardMetrics(props.sections, overviewMetricIds, props.filters));
const charts = computed(() =>
  props.sections.flatMap(({ section, trend }) => (trend ? [{ section, trend }] : [])),
);
const activity = computed(() => {
  const tables = props.sections.flatMap((block) => block.tables);
  return activityIds.flatMap((id) => tables.filter((table) => table.id === id));
});
const details = computed(() =>
  props.sections
    .map((block) => ({
      section: block.section,
      metrics: dashboardMetrics([block], dashboardDetailMetricIds, props.filters),
      tables: block.tables.filter(
        (table) => dashboardTableIds.has(table.id) && !activityIds.includes(table.id),
      ),
    }))
    .filter((block) => block.metrics.length || block.tables.length),
);
</script>

<template>
  <section v-if="metrics.length" class="dashboard-section" aria-labelledby="dashboard-indicators">
    <h2 id="dashboard-indicators" class="analytics-section-title">Indicadores principales</h2>
    <ReportMetrics :metrics :timezone show-variation />
  </section>
  <section v-if="charts.length" class="dashboard-section" aria-labelledby="dashboard-trends">
    <h2 id="dashboard-trends" class="analytics-section-title">Evolución del período</h2>
    <div class="dashboard-columns">
      <ReportChart
        v-for="item in charts"
        :key="item.section"
        :trend="item.trend"
        :timezone
        compact
      />
    </div>
  </section>
  <section v-if="activity.length" class="dashboard-section" aria-labelledby="dashboard-activity">
    <h2 id="dashboard-activity" class="analytics-section-title">Actividad e inventario</h2>
    <div class="dashboard-columns dashboard-activity-columns">
      <ReportTable
        v-for="table in activity"
        :key="table.id"
        :class="{ 'dashboard-recent-sales': table.id === 'recent-sales' }"
        :table
        :timezone
        :preview="6"
      />
    </div>
  </section>
  <section v-if="details.length" class="dashboard-section" aria-labelledby="dashboard-details">
    <h2 id="dashboard-details" class="analytics-section-title">Detalle por módulo</h2>
    <div class="dashboard-detail-list">
      <details v-for="block in details" :key="block.section" class="dashboard-detail">
        <summary>{{ analyticsSectionLabels[block.section] }}</summary>
        <div class="dashboard-detail-body">
          <RouterLink
            class="inline-action"
            :to="{ name: 'reports', query: { ...filters, section: block.section } }"
          >
            Ver reporte de {{ analyticsSectionLabels[block.section].toLowerCase() }}
          </RouterLink>
          <ReportMetrics :metrics="block.metrics" :timezone compact show-variation />
          <div v-if="block.tables.length" class="dashboard-columns">
            <ReportTable
              v-for="table in block.tables"
              :key="table.id"
              :table
              :timezone
              :preview="6"
            />
          </div>
        </div>
      </details>
    </div>
  </section>
  <p
    v-if="!metrics.length && !charts.length && !activity.length && !details.length"
    class="analytics-empty"
  >
    Sin datos para los filtros aplicados.
  </p>
</template>
