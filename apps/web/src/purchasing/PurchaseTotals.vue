<script setup lang="ts">
import type { PurchasePreview } from '@max-sport/shared';
import { inputCurrencyLabel } from '../master-data/field-types';
import { formatMoney } from './form';
defineProps<{
  totals: Omit<PurchasePreview, 'lines'> & {
    paidUsd?: string;
    balanceUsd?: string | null;
    balanceOriginal?: string | null;
  };
  currency: string;
}>();
</script>

<template>
  <dl class="purchase-totals">
    <div class="purchase-total-main">
      <dt>{{ currency === 'USD' ? 'Total' : 'Total en moneda original' }}</dt>
      <dd>{{ formatMoney(totals.totalOriginal, inputCurrencyLabel(currency)) }}</dd>
    </div>
    <div v-if="currency !== 'USD'" class="purchase-total-main">
      <dt>Equivalente en USD</dt>
      <dd>{{ formatMoney(totals.totalUsd, 'USD') }}</dd>
    </div>
    <div>
      <dt>Pares</dt>
      <dd>{{ totals.pairCount }}</dd>
    </div>
    <div>
      <dt>Mercancía</dt>
      <dd>{{ formatMoney(totals.subtotalOriginal, inputCurrencyLabel(currency)) }}</dd>
    </div>
    <div>
      <dt>Flete</dt>
      <dd>{{ formatMoney(totals.freightOriginal, inputCurrencyLabel(currency)) }}</dd>
    </div>
    <div v-if="totals.unitsPerUsd">
      <dt>Tasa aplicada</dt>
      <dd>1 USD = {{ formatMoney(totals.unitsPerUsd, inputCurrencyLabel(currency)) }}</dd>
    </div>
    <div v-if="totals.balanceUsd != null">
      <dt>Pagado</dt>
      <dd>{{ formatMoney(totals.paidUsd, 'USD') }}</dd>
    </div>
    <div v-if="totals.balanceUsd != null" class="purchase-balance">
      <dt>Saldo pendiente</dt>
      <dd>
        {{ formatMoney(totals.balanceUsd, 'USD') }}
        <small v-if="totals.balanceOriginal != null && currency !== 'USD'"
          >· {{ formatMoney(totals.balanceOriginal, inputCurrencyLabel(currency)) }}</small
        >
      </dd>
    </div>
  </dl>
</template>
