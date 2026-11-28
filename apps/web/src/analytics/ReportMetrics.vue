<script setup lang="ts">
import type { AnalyticsMetric } from '@max-sport/shared';
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { actionLink, formatValue } from './form';

const props = defineProps<{
  metrics: AnalyticsMetric[];
  timezone: string;
  compact?: boolean;
  hideComparison?: boolean;
  showVariation?: boolean;
}>();

const numericFormats = new Set(['USD', 'COUNT', 'PERCENT']);
const decimalParts = /^(-?\d+)(?:\.(\d+))?$/;

function variation(item: AnalyticsMetric) {
  if (!numericFormats.has(item.format) || item.value == null || item.previous == null) return;
  const current = decimalParts.exec(item.value);
  const previous = decimalParts.exec(item.previous);
  if (!current || !previous) return;
  const scale = Math.max(current[2]?.length ?? 0, previous[2]?.length ?? 0);
  const scaled = ([, whole, fraction = '']: RegExpExecArray) =>
    BigInt(whole! + fraction.padEnd(scale, '0'));
  const value = scaled(current);
  const base = scaled(previous);
  if (value > base) return { label: 'Subió', icon: 'pi-arrow-up' };
  if (value < base) return { label: 'Bajó', icon: 'pi-arrow-down' };
}

const cards = computed(() =>
  props.metrics.map((item) => ({
    item,
    change: props.showVariation ? variation(item) : undefined,
  })),
);

const icons: Record<string, string> = {
  'net-sales': 'pi-chart-line',
  collectedUsd: 'pi-wallet',
  'sales-count': 'pi-shopping-cart',
  'average-ticket': 'pi-tag',
  'net-profit': 'pi-chart-bar',
  margin: 'pi-percentage',
  'stock-available': 'pi-box',
};
</script>

<template>
  <dl
    v-if="metrics.length"
    class="analytics-metrics"
    :class="{ 'analytics-metrics-compact': compact }"
  >
    <div v-for="{ item, change } in cards" :key="item.id" class="analytics-metric">
      <dt>
        <i
          v-if="!compact && icons[item.id]"
          class="pi analytics-metric-icon"
          :class="icons[item.id]"
          aria-hidden="true"
        />
        <span>{{ item.label }}</span>
      </dt>
      <dd>
        <component
          :is="item.action ? RouterLink : 'span'"
          :to="item.action ? actionLink(item.action) : undefined"
          :aria-label="
            item.action
              ? item.label + ', ' + formatValue(item.value, item.format, timezone)
              : undefined
          "
        >
          {{ formatValue(item.value, item.format, timezone) }}
          <i
            v-if="item.action"
            class="pi pi-arrow-up-right analytics-metric-link"
            aria-hidden="true"
          />
        </component>
      </dd>
      <dd v-if="!hideComparison && item.previous !== undefined" class="analytics-comparison">
        <span>Anterior {{ formatValue(item.previous, item.format, timezone) }}</span>
        <span v-if="change" class="dashboard-variation">
          <i class="pi" :class="change.icon" aria-hidden="true" />
          {{ change.label }}
        </span>
      </dd>
      <dd v-else-if="showVariation && !compact" class="dashboard-metric-note">
        Sin comparación histórica
      </dd>
    </div>
  </dl>
</template>
