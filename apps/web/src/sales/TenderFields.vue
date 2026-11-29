<script setup lang="ts">
import { accountKindLabels, accountKindSchema } from '@max-sport/shared';
import type { SalePreview } from '@max-sport/shared';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import { ref, watch } from 'vue';
import { textField, inputCurrencyLabel } from '../master-data/field-types';
import LookupSelect from '../master-data/LookupSelect.vue';
import { findRecord } from '../master-data/service';
import { failureMessage, formatMoney } from '../purchasing/form';
import type { TenderDraft } from './form';
import UsdRateField from './UsdRateField.vue';

defineProps<{
  change?: boolean;
  accountLabel?: string;
  hideReference?: boolean;
  quoteAt?: string;
  showMethod?: boolean;
  quote?: SalePreview['tenders'][number];
}>();
const draft = defineModel<TenderDraft>({ required: true });
const currency = ref('');
const kind = ref<keyof typeof accountKindLabels>();
const error = ref('');
watch(
  () => draft.value.accountId,
  async (id, _previous, onCleanup) => {
    let current = true;
    onCleanup(() => {
      current = false;
    });
    currency.value = '';
    kind.value = undefined;
    error.value = '';
    if (typeof id !== 'string') return;
    try {
      const entry = await findRecord('accounts', id);
      if (!current) return;
      currency.value = textField(entry, 'currencyCode');
      const method = accountKindSchema.safeParse(entry.kind);
      if (method.success) kind.value = method.data;
    } catch (failure) {
      if (current) error.value = failureMessage(failure, 'No se pudo consultar la cuenta.');
    }
  },
  { immediate: true },
);
</script>

<template>
  <div class="sale-fields" :class="{ 'tender-cashier-fields': showMethod }">
    <div class="field">
      <label :id="draft.key + '-account-label'" :for="draft.key + '-account'">{{
        accountLabel ?? (change ? 'Cuenta de efectivo' : 'Cuenta de cobro')
      }}</label>
      <LookupSelect
        :id="draft.key + '-account'"
        :labelled-by="draft.key + '-account-label'"
        v-model="draft.accountId"
        resource="accounts"
        clearable
        @update:model-value="draft.rate = ''"
      />
      <Message
        v-if="error || (change && kind && kind !== 'CASH')"
        severity="error"
        size="small"
        variant="simple"
      >
        {{ error || 'Selecciona una cuenta de efectivo para el vuelto.' }}
      </Message>
    </div>
    <div class="field">
      <label :for="draft.key + '-amount'"
        >Importe{{ currency ? ' en ' + inputCurrencyLabel(currency) : '' }}</label
      >
      <InputText
        :id="draft.key + '-amount'"
        v-model="draft.amount"
        inputmode="decimal"
        maxlength="25"
        fluid
      />
    </div>
    <UsdRateField
      v-if="currency && currency !== 'USD'"
      :id="draft.key + '-rate'"
      :currency
      :quote-at="quoteAt"
      v-model="draft.rate"
    />
    <component
      :is="showMethod ? 'details' : 'div'"
      v-if="!change && !hideReference"
      :class="{ 'tender-cashier-reference': showMethod }"
    >
      <summary v-if="showMethod">
        Referencia del cobro<span v-if="draft.reference"> · Agregada</span>
      </summary>
      <div class="field">
        <label :for="draft.key + '-reference'">Referencia del cobro</label>
        <InputText :id="draft.key + '-reference'" v-model="draft.reference" maxlength="120" fluid />
      </div>
    </component>
  </div>
  <dl
    v-if="(showMethod && kind) || (quote && quote.currencyCode !== 'USD')"
    class="tender-cashier-summary"
  >
    <div v-if="showMethod && kind">
      <dt>Método</dt>
      <dd>{{ accountKindLabels[kind] }}</dd>
    </div>
    <div v-if="quote && quote.currencyCode !== 'USD'">
      <dt>Equivalente en USD</dt>
      <dd>{{ formatMoney(quote.amountUsd, 'USD') }}</dd>
      <small
        >1 USD = {{ formatMoney(quote.unitsPerUsd, inputCurrencyLabel(quote.currencyCode)) }}</small
      >
    </div>
  </dl>
</template>
