<script setup lang="ts">
import { inputCurrencyLabel } from '../master-data/field-types';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import { ref, watch } from 'vue';
import FormFeedback from '../components/FormFeedback.vue';
import FormLabel from '../components/FormLabel.vue';
import LookupSelect from '../master-data/LookupSelect.vue';
import { findRecord } from '../master-data/service';
import { asDate, failureMessage } from './form';
import type { PaymentDraft } from './form';
import { getQuote } from './service';

defineProps<{ disabled?: boolean; errors?: Record<string, string> }>();
const model = defineModel<PaymentDraft>({ required: true });
const currency = defineModel<string>('currency', { required: true });
const error = ref('');
const reading = ref(false);

watch(
  () => model.value.accountId,
  async (accountId, _previous, onCleanup) => {
    let current = true;
    onCleanup(() => {
      current = false;
    });
    currency.value = '';
    model.value.rate = '';
    reading.value = false;
    error.value = '';
    if (typeof accountId !== 'string' || !accountId) return;
    reading.value = true;
    try {
      const account = await findRecord('accounts', accountId);
      if (current) currency.value = String(account.currencyCode);
    } catch (failure) {
      if (current)
        error.value = failureMessage(failure, 'No se pudo consultar la moneda de la cuenta.');
    } finally {
      if (current) reading.value = false;
    }
  },
  { immediate: true },
);

async function fillRate() {
  const code = currency.value;
  const at = asDate(model.value.paidAt);
  if (!code || !at) return;
  reading.value = true;
  error.value = '';
  try {
    const quote = await getQuote(code, at);
    if (code !== currency.value || at !== asDate(model.value.paidAt)) return;
    if (quote) model.value.rate = quote.unitsPerUsd;
    else error.value = 'Ingresa la tasa explícita que se aplicó a este pago.';
  } catch (failure) {
    error.value = failureMessage(failure, 'No se pudo consultar la tasa.');
  } finally {
    reading.value = false;
  }
}
</script>

<template>
  <div class="record-fields">
    <div class="record-field">
      <FormLabel id="supplier-payment-account-label" for="supplier-payment-account" required
        >Cuenta de salida</FormLabel
      >
      <LookupSelect
        id="supplier-payment-account"
        v-model="model.accountId"
        labelled-by="supplier-payment-account-label"
        resource="accounts"
        required
        :invalid="Boolean(errors?.accountId)"
        :described-by="errors?.accountId ? 'supplier-payment-account-error' : undefined"
        :disabled="disabled"
      />
      <FormFeedback id="supplier-payment-account-error" :error="errors?.accountId" />
    </div>
    <div class="record-field">
      <FormLabel for="supplier-payment-date" required>Fecha del pago</FormLabel>
      <InputText
        id="supplier-payment-date"
        v-model="model.paidAt"
        type="datetime-local"
        step="1"
        aria-required="true"
        :invalid="Boolean(errors?.paidAt)"
        :aria-described-by="errors?.paidAt ? 'supplier-payment-date-error' : undefined"
        :disabled="disabled"
        fluid
      />
      <FormFeedback id="supplier-payment-date-error" :error="errors?.paidAt" />
    </div>
    <div class="record-field">
      <FormLabel for="supplier-payment-amount" required
        >Importe {{ inputCurrencyLabel(currency) }}</FormLabel
      >
      <InputText
        id="supplier-payment-amount"
        v-model="model.amount"
        inputmode="decimal"
        maxlength="25"
        aria-required="true"
        :invalid="Boolean(errors?.amountOriginal)"
        :aria-described-by="errors?.amountOriginal ? 'supplier-payment-amount-error' : undefined"
        :disabled="disabled"
        fluid
      />
      <FormFeedback id="supplier-payment-amount-error" :error="errors?.amountOriginal" />
    </div>
    <div v-if="currency && currency !== 'USD'" class="record-field">
      <FormLabel for="supplier-payment-rate" required
        >1 USD = X {{ inputCurrencyLabel(currency) }}</FormLabel
      >
      <InputText
        id="supplier-payment-rate"
        v-model="model.rate"
        inputmode="decimal"
        maxlength="31"
        aria-required="true"
        :invalid="Boolean(errors?.unitsPerUsd)"
        :aria-described-by="errors?.unitsPerUsd ? 'supplier-payment-rate-error' : undefined"
        :disabled="disabled"
        fluid
      />
      <FormFeedback id="supplier-payment-rate-error" :error="errors?.unitsPerUsd" />
      <Button
        type="button"
        label="Cargar tasa registrada"
        size="small"
        text
        class="procurement-inline"
        :loading="reading"
        :disabled="disabled || reading"
        @click="fillRate"
      />
    </div>
    <div class="record-field">
      <label for="supplier-payment-reference">Referencia</label>
      <InputText
        id="supplier-payment-reference"
        v-model="model.reference"
        maxlength="120"
        :invalid="Boolean(errors?.reference)"
        :aria-described-by="errors?.reference ? 'supplier-payment-reference-error' : undefined"
        :disabled="disabled"
        fluid
      />
      <FormFeedback id="supplier-payment-reference-error" :error="errors?.reference" />
    </div>
  </div>
  <Message v-if="error" severity="error">{{ error }}</Message>
</template>
