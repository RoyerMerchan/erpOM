<script setup lang="ts">
import { createLayawayInput } from '@max-sport/shared';
import type { CreateLayawayInput } from '@max-sport/shared';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import FormTextarea from '../components/FormTextarea.vue';
import FormFeedback from '../components/FormFeedback.vue';
import FormLabel from '../components/FormLabel.vue';
import { fieldIssueMessages } from '../master-data/field-types';
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { cartInput, paymentInputs } from '../after-sale/form';
import type { StockSelection } from '../after-sale/form';
import { createLayaway } from '../after-sale/service';
import StockCart from '../after-sale/StockCart.vue';
import TenderList from '../after-sale/TenderList.vue';
import { ApiRequestError } from '../api';
import AppShell from '../components/AppShell.vue';
import PageHeading from '../components/PageHeading.vue';
import { browserTimeZone } from '../master-data/field-types';
import type { FieldValue } from '../master-data/field-types';
import LookupSelect from '../master-data/LookupSelect.vue';
import { asDate, operationKey } from '../purchasing/form';
import type { TenderDraft } from '../sales/form';

const router = useRouter();
const customerId = ref<FieldValue>(null);
const expires = ref('');
const notes = ref('');
const cart = ref<StockSelection[]>([]);
const payments = ref<TenderDraft[]>([]);
const posting = ref(false);
const attempt = ref<CreateLayawayInput>();
const error = ref('');
const fieldErrors = ref<Record<string, string>>({});
const extraFields = ref<HTMLDetailsElement>();
const idFor = operationKey();

async function reserve() {
  if (posting.value) return;
  if (!attempt.value) {
    const body = {
      customerId: customerId.value,
      expiresAt: expires.value ? asDate(expires.value) : null,
      notes: notes.value,
      items: cartInput(cart.value),
      payments: paymentInputs(payments.value),
    };
    const input = createLayawayInput.safeParse({ ...body, operationId: idFor(body) });
    if (!input.success) {
      fieldErrors.value = fieldIssueMessages(input.error.issues);
      if ((fieldErrors.value.expiresAt || fieldErrors.value.notes) && extraFields.value) {
        extraFields.value.open = true;
      }
      error.value =
        input.error.issues.find(
          ({ path }) => path[0] !== 'customerId' && path[0] !== 'expiresAt' && path[0] !== 'notes',
        )?.message ?? '';
      return;
    }
    attempt.value = input.data;
  }
  posting.value = true;
  fieldErrors.value = {};
  error.value = '';
  try {
    const record = await createLayaway(attempt.value);
    await router.replace({ name: 'layaway-detail', params: { id: record.id } });
  } catch (failure) {
    if (
      failure instanceof ApiRequestError &&
      failure.status &&
      failure.status >= 400 &&
      failure.status < 500
    ) {
      attempt.value = undefined;
      error.value = failure.message;
    } else {
      error.value =
        'No pudimos comprobar si se guardó. Pulsa Comprobar reserva para consultar el mismo intento.';
    }
  } finally {
    posting.value = false;
  }
}
</script>

<template>
  <AppShell>
    <header class="module-heading">
      <div>
        <RouterLink :to="{ name: 'layaways' }" class="inline-action">Volver a apartados</RouterLink>
        <PageHeading title="Nuevo apartado" />
        <p>Elige cliente y tallas. Los pares se reservan y la venta se registra al entregar.</p>
      </div>
    </header>
    <div class="pos-layout layaway-editor" :inert="posting" :aria-busy="posting">
      <StockCart v-model="cart" heading="Tallas para reservar" show-unit-price :inert="!!attempt" />
      <section class="sale-panel activity-stack" aria-labelledby="layaway-details">
        <h2 id="layaway-details">Datos del apartado</h2>
        <form class="activity-stack" @submit.prevent="reserve">
          <div class="activity-stack" :inert="!!attempt">
            <div class="field">
              <FormLabel id="layaway-customer-label" for="layaway-customer" required
                >Cliente</FormLabel
              >
              <LookupSelect
                id="layaway-customer"
                labelled-by="layaway-customer-label"
                v-model="customerId"
                resource="customers"
                :invalid="Boolean(fieldErrors.customerId)"
                :described-by="fieldErrors.customerId ? 'layaway-customer-error' : undefined"
                placeholder="Selecciona un cliente"
                clearable
                required
              />
              <FormFeedback id="layaway-customer-error" :error="fieldErrors.customerId" />
            </div>
            <details ref="extraFields" class="pos-section">
              <summary>Fecha límite y notas</summary>
              <div class="field">
                <label for="layaway-expiry">Vencimiento opcional</label>
                <InputText
                  id="layaway-expiry"
                  v-model="expires"
                  type="datetime-local"
                  aria-describedby="layaway-tz"
                  :invalid="Boolean(fieldErrors.expiresAt)"
                  fluid
                />
                <FormFeedback
                  id="layaway-tz"
                  :error="fieldErrors.expiresAt"
                  :hint="browserTimeZone"
                />
              </div>
              <div class="field">
                <label for="layaway-note">Notas</label>
                <FormTextarea
                  id="layaway-note"
                  v-model="notes"
                  rows="2"
                  maxlength="2000"
                  :invalid="Boolean(fieldErrors.notes)"
                  :aria-describedby="fieldErrors.notes ? 'layaway-notes-error' : undefined"
                />
                <FormFeedback
                  v-if="fieldErrors.notes"
                  id="layaway-notes-error"
                  :error="fieldErrors.notes"
                />
              </div>
            </details>
            <section
              class="activity-stack layaway-deposit"
              aria-labelledby="layaway-initial-deposit"
            >
              <h3 id="layaway-initial-deposit">Anticipo inicial (opcional)</h3>
              <TenderList v-model="payments" label="Abono" show-method />
            </section>
          </div>
          <Message v-if="error" severity="error">{{ error }}</Message>
          <Button
            type="submit"
            :label="attempt && !posting ? 'Comprobar reserva' : 'Reservar tallas'"
            icon="pi pi-bookmark"
            class="sale-primary"
            :loading="posting"
          />
        </form>
      </section>
    </div>
  </AppShell>
</template>
