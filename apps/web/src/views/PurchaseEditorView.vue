<script setup lang="ts">
import { contactInput, purchaseInput, variantRecord } from '@max-sport/shared';
import type { PurchaseInput, PurchasePreview } from '@max-sport/shared';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import FormTextarea from '../components/FormTextarea.vue';
import FormFeedback from '../components/FormFeedback.vue';
import FormLabel from '../components/FormLabel.vue';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppShell from '../components/AppShell.vue';
import PageHeading from '../components/PageHeading.vue';
import {
  browserTimeZone,
  fieldIssueMessages,
  localDateInput,
  inputCurrencyLabel,
  timeLabel,
} from '../master-data/field-types';
import type { Field, FieldValue, FormValues } from '../master-data/field-types';
import LookupSelect from '../master-data/LookupSelect.vue';
import RecordFields from '../master-data/RecordFields.vue';
import { findRecord, saveRecord } from '../master-data/service';
import {
  asDate,
  createGroup,
  decimalText,
  failureMessage,
  groupIssueMessages,
  modelGroupPayload,
  purchaseSummaryError,
} from '../purchasing/form';
import type { GroupFieldErrors } from '../purchasing/form';
import PurchaseTotals from '../purchasing/PurchaseTotals.vue';
import {
  createDraft,
  getInventory,
  getPurchase,
  getQuote,
  previewDraft,
  updateDraft,
} from '../purchasing/service';
import SizeMatrix from '../purchasing/SizeMatrix.vue';
import { useSessionStore } from '../stores/session';

const props = defineProps<{ id?: string; variantId?: string }>();
const router = useRouter();
const route = useRoute();
const fromPurchases = computed(() => route.query.desde === 'compras');
const session = useSessionStore();
const toast = useToast();
const draft = reactive({
  supplierId: null as FieldValue,
  documentAt: localDateInput(new Date()),
  reference: '',
  notes: '',
  currencyCode: 'USD' as FieldValue,
  rate: '',
  freight: '',
  groups: [createGroup()],
});
const revision = ref(0);
const preview = ref<PurchasePreview>();
const error = ref('');
const loadError = ref('');
const loading = ref(Boolean(props.id || props.variantId));
const restock = ref<ReturnType<typeof variantRecord.parse>>();
const restockAutoCost = ref<string>();
const restockLine = computed(() =>
  draft.groups[0]?.rows.find((line) => line.size === restock.value?.size),
);
const active = ref<'preview' | 'save' | 'quote'>();
const purchaseErrors = ref<Record<string, string>>({});
const groupErrors = ref<GroupFieldErrors[]>([]);
const restockErrors = computed(() =>
  restock.value ? groupErrors.value[0]?.bySize[restock.value.size] : undefined,
);
const purchaseExtras = ref<HTMLDetailsElement>();
const currency = computed(() => (typeof draft.currencyCode === 'string' ? draft.currencyCode : ''));
const restockCostHint = computed(() =>
  currency.value === 'USD' && restockAutoCost.value
    ? 'Se cargó el último costo registrado en USD.'
    : undefined,
);
const appliedQuote = ref<{
  currency: string;
  documentAt: string;
  unitsPerUsd: string;
  effectiveAt: string;
}>();
const quoteHint = computed(() => {
  const quote = appliedQuote.value;
  if (
    quote?.currency === currency.value &&
    quote.documentAt === asDate(draft.documentAt) &&
    quote.unitsPerUsd === draft.rate
  ) {
    return 'Tasa registrada desde ' + timeLabel(quote.effectiveAt);
  }
  return 'Introduce la tasa aplicada a esta compra.';
});
const supplierOpen = ref(false);
const supplierSaving = ref(false);
const supplierError = ref('');
const supplierFieldErrors = ref<Record<string, string>>({});
const supplierDraft = ref<FormValues>({});
const contactFields: Field[] = [
  { key: 'name', label: 'Nombre', required: true, max: 160 },
  { key: 'document', label: 'Documento', max: 60 },
  { key: 'phone', label: 'Teléfono', max: 60 },
  { key: 'email', label: 'Correo electrónico', max: 254 },
];

const payload = computed(() => ({
  supplierId: draft.supplierId,
  documentAt: asDate(draft.documentAt),
  reference: draft.reference,
  notes: draft.notes,
  currencyCode: draft.currencyCode,
  unitsPerUsd: currency.value === 'USD' ? null : decimalText(draft.rate) || null,
  freightOriginal: decimalText(draft.freight) || '0',
  groups: draft.groups.map(modelGroupPayload),
}));
watch(payload, () => {
  preview.value = undefined;
  error.value = '';
  purchaseErrors.value = {};
  groupErrors.value = [];
});
watch(currency, (next) => {
  if (!restockLine.value || !restockAutoCost.value) return;
  if (next !== 'USD' && restockLine.value.cost === restockAutoCost.value) {
    restockLine.value.cost = '';
  } else if (next === 'USD' && !restockLine.value.cost.trim()) {
    restockLine.value.cost = restockAutoCost.value;
  }
});

async function load() {
  if (!props.id && !props.variantId) return;
  loading.value = true;
  loadError.value = '';
  try {
    if (props.variantId) {
      await loadRestock(props.variantId);
      return;
    }
    if (!props.id) return;
    const current = await getPurchase(props.id);
    const data = current.draft;
    if (!data) {
      loadError.value = 'La compra está cerrada. Abre el detalle para verla.';
      return;
    }
    Object.assign(draft, {
      supplierId: data.supplierId,
      documentAt: localDateInput(data.documentAt),
      reference: data.reference ?? '',
      notes: data.notes ?? '',
      currencyCode: data.currencyCode,
      rate: data.unitsPerUsd ?? '',
      freight: data.freightOriginal,
      groups: data.groups.map(createGroup),
    });
    revision.value = current.revision;
  } catch (failure) {
    loadError.value = failureMessage(
      failure,
      props.variantId ? 'No se pudo abrir la talla para reponer.' : 'No se pudo abrir el borrador.',
    );
  } finally {
    loading.value = false;
  }
}

async function loadRestock(variantId: string) {
  const id = variantRecord.shape.id.safeParse(variantId);
  if (!id.success) {
    loadError.value = 'La talla indicada no es válida.';
    return;
  }
  const item = variantRecord.parse(await findRecord('variants', id.data));
  const group = createGroup();
  const line = group.rows.find(({ size }) => size === item.size);
  if (!item.active || !line) {
    loadError.value = 'La talla seleccionada no está disponible para reponer.';
    return;
  }
  group.modelId = item.modelId;
  group.color = item.color ?? '';
  let lastCost: string | null = null;
  if (session.can('inventory.read') && session.can('costs.read')) {
    try {
      const result = await getInventory({ variantId: id.data, limit: '1', page: '1' });
      lastCost = result.items[0]?.lastCostUsd ?? null;
    } catch {
      lastCost = null;
    }
  }
  restockAutoCost.value = lastCost ?? undefined;
  Object.assign(line, {
    selected: true,
    quantity: '',
    cost: currency.value === 'USD' && lastCost ? lastCost : '',
    price: item.salePriceUsd,
  });
  draft.groups = [group];
  restock.value = item;
}

function validated(): PurchaseInput | undefined {
  error.value = '';
  purchaseErrors.value = {};
  groupErrors.value = [];
  const parsed = purchaseInput.safeParse(payload.value);
  if (parsed.success) return parsed.data;
  purchaseErrors.value = fieldIssueMessages(parsed.error.issues);
  groupErrors.value = groupIssueMessages(parsed.error.issues, payload.value.groups);
  const { reference, freightOriginal, notes } = purchaseErrors.value;
  if ((reference || freightOriginal || notes) && purchaseExtras.value) {
    purchaseExtras.value.open = true;
  }
  error.value = purchaseSummaryError(
    parsed.error.issues,
    payload.value.groups,
    Boolean(restock.value),
  );
}

async function calculate() {
  const input = validated();
  if (!input || active.value) return;
  const before = JSON.stringify(payload.value);
  active.value = 'preview';
  try {
    const result = await previewDraft(input);
    if (before === JSON.stringify(payload.value)) preview.value = result;
  } catch (failure) {
    error.value = failureMessage(failure, 'No se pudo calcular la vista previa.');
  } finally {
    active.value = undefined;
  }
}

async function useLatestQuote() {
  if (active.value) return;
  error.value = '';
  const code = currency.value;
  const date = asDate(draft.documentAt);
  if (!code || !date) {
    error.value = 'Indica la moneda y la fecha del documento.';
    return;
  }
  active.value = 'quote';
  try {
    const quote = await getQuote(code, date);
    if (code !== currency.value || date !== asDate(draft.documentAt)) return;
    if (quote) {
      draft.rate = quote.unitsPerUsd;
      appliedQuote.value = {
        currency: code,
        documentAt: date,
        unitsPerUsd: quote.unitsPerUsd,
        effectiveAt: quote.effectiveAt,
      };
    } else
      error.value = 'No hay una tasa registrada para esa fecha. Ingresa la tasa que vas a aplicar.';
  } catch (failure) {
    error.value = failureMessage(failure, 'No se pudo consultar la tasa.');
  } finally {
    active.value = undefined;
  }
}

async function save() {
  const data = validated();
  if (!data || active.value) return;
  active.value = 'save';
  try {
    const result = props.id
      ? await updateDraft(props.id, revision.value, data)
      : await createDraft(data);
    toast.add({ severity: 'success', summary: 'Borrador guardado', life: 3200 });
    await router.replace({ name: 'purchase-detail', params: { id: result.id } });
  } catch (failure) {
    error.value = failureMessage(failure, 'No se pudo guardar el borrador.');
  } finally {
    active.value = undefined;
  }
}

function openSupplier() {
  supplierError.value = '';
  supplierFieldErrors.value = {};
  supplierDraft.value = { name: '', document: '', phone: '', email: '' };
  supplierOpen.value = true;
}
async function addSupplier() {
  if (supplierSaving.value) return;
  supplierError.value = '';
  supplierFieldErrors.value = {};
  const normalize = (key: string) => String(supplierDraft.value[key] ?? '').trim() || null;
  const parsed = contactInput.safeParse({
    name: normalize('name') ?? '',
    document: normalize('document'),
    phone: normalize('phone'),
    email: normalize('email'),
    address: null,
    notes: null,
  });
  if (!parsed.success) {
    supplierFieldErrors.value = fieldIssueMessages(parsed.error.issues);
    supplierError.value = parsed.error.issues.find((issue) => !issue.path.length)?.message ?? '';
    return;
  }
  supplierSaving.value = true;
  try {
    const supplier = await saveRecord('suppliers', null, parsed.data);
    draft.supplierId = supplier.id;
    supplierOpen.value = false;
  } catch (failure) {
    supplierError.value = failureMessage(failure, 'No se pudo crear el proveedor.');
  } finally {
    supplierSaving.value = false;
  }
}
onMounted(load);
</script>

<template>
  <AppShell>
    <RouterLink
      :to="
        id
          ? { name: 'purchase-detail', params: { id } }
          : { name: fromPurchases ? 'purchases' : 'inventory' }
      "
      class="inline-action procurement-back"
    >
      {{ id ? 'Volver al detalle' : fromPurchases ? 'Volver a compras' : 'Volver a existencias' }}
    </RouterLink>
    <header class="module-heading">
      <div>
        <PageHeading
          :title="id ? 'Editar borrador' : variantId ? 'Agregar más pares' : 'Agregar existencia'"
          :help="
            variantId
              ? 'La talla está seleccionada. Indica los pares recibidos y su costo para registrar la entrada en Compras.'
              : undefined
          "
        />
        <p v-if="!id">Al confirmar la recepción, sumas los pares y registras la compra.</p>
      </div>
    </header>
    <p v-if="loading" class="records-empty" role="status">Cargando compra…</p>
    <Message v-else-if="loadError" severity="error"
      >{{ loadError }}
      <button type="button" class="inline-action" @click="load">Reintentar</button></Message
    >
    <form v-else class="purchase-entry-layout" novalidate @submit.prevent="save">
      <div class="procurement-stack purchase-entry-fields">
        <section class="records-panel procurement-card" aria-labelledby="purchase-document">
          <h2 id="purchase-document">Proveedor y fecha</h2>
          <div class="record-fields procurement-fields">
            <div class="record-field">
              <FormLabel id="purchase-supplier-label" for="purchase-supplier" required
                >Proveedor</FormLabel
              >
              <LookupSelect
                id="purchase-supplier"
                v-model="draft.supplierId"
                labelled-by="purchase-supplier-label"
                :described-by="purchaseErrors.supplierId ? 'purchase-supplier-error' : undefined"
                :invalid="Boolean(purchaseErrors.supplierId)"
                resource="suppliers"
                required
              />
              <FormFeedback id="purchase-supplier-error" :error="purchaseErrors.supplierId" />
              <button
                v-if="session.can('suppliers.create')"
                type="button"
                class="inline-action procurement-inline"
                @click="openSupplier"
              >
                Crear proveedor
              </button>
            </div>
            <div class="record-field">
              <FormLabel for="purchase-date" required>Fecha del documento</FormLabel>
              <InputText
                id="purchase-date"
                v-model="draft.documentAt"
                type="datetime-local"
                step="1"
                aria-required="true"
                aria-describedby="purchase-date-hint"
                :invalid="Boolean(purchaseErrors.documentAt)"
                fluid
              />
              <FormFeedback
                id="purchase-date-hint"
                :error="purchaseErrors.documentAt"
                :hint="browserTimeZone"
              />
            </div>
          </div>
          <div class="purchase-form-section">
            <h3>Moneda y tasa de cambio</h3>
            <div class="record-fields procurement-fields">
              <div class="record-field">
                <FormLabel id="purchase-currency-label" for="purchase-currency" required
                  >Moneda de la compra</FormLabel
                >
                <LookupSelect
                  id="purchase-currency"
                  v-model="draft.currencyCode"
                  labelled-by="purchase-currency-label"
                  :described-by="
                    purchaseErrors.currencyCode ? 'purchase-currency-error' : undefined
                  "
                  :invalid="Boolean(purchaseErrors.currencyCode)"
                  resource="currencies"
                  required
                  @update:model-value="draft.rate = ''"
                />
                <FormFeedback id="purchase-currency-error" :error="purchaseErrors.currencyCode" />
              </div>
              <div v-if="currency && currency !== 'USD'" class="record-field">
                <FormLabel for="purchase-rate" required
                  >1 USD = X {{ inputCurrencyLabel(currency) }}</FormLabel
                >
                <InputText
                  id="purchase-rate"
                  v-model="draft.rate"
                  inputmode="decimal"
                  maxlength="31"
                  aria-required="true"
                  aria-describedby="purchase-rate-hint"
                  :invalid="Boolean(purchaseErrors.unitsPerUsd)"
                  fluid
                />
                <FormFeedback
                  id="purchase-rate-hint"
                  :error="purchaseErrors.unitsPerUsd"
                  :hint="quoteHint"
                />
                <Button
                  type="button"
                  text
                  size="small"
                  label="Cargar tasa registrada"
                  class="procurement-inline"
                  :loading="active === 'quote'"
                  :disabled="Boolean(active)"
                  @click="useLatestQuote"
                />
              </div>
            </div>
          </div>
          <details ref="purchaseExtras" class="pos-section">
            <summary>Factura, envío y notas</summary>
            <div class="record-fields procurement-fields">
              <div class="record-field">
                <label for="purchase-reference">Factura o referencia</label>
                <InputText
                  id="purchase-reference"
                  v-model="draft.reference"
                  maxlength="120"
                  :invalid="Boolean(purchaseErrors.reference)"
                  :aria-describedby="
                    purchaseErrors.reference ? 'purchase-reference-error' : undefined
                  "
                  fluid
                />
                <FormFeedback
                  v-if="purchaseErrors.reference"
                  id="purchase-reference-error"
                  :error="purchaseErrors.reference"
                />
              </div>
              <div class="record-field">
                <label for="purchase-freight"
                  >Costo de envío en {{ inputCurrencyLabel(currency) }}</label
                ><InputText
                  id="purchase-freight"
                  v-model="draft.freight"
                  inputmode="decimal"
                  maxlength="25"
                  aria-describedby="purchase-freight-hint"
                  :invalid="Boolean(purchaseErrors.freightOriginal)"
                  fluid
                />
                <FormFeedback
                  id="purchase-freight-hint"
                  :error="purchaseErrors.freightOriginal"
                  hint="El costo de envío del proveedor se distribuye entre los pares."
                />
              </div>
              <div class="record-field record-field-wide">
                <label for="purchase-notes">Observaciones</label
                ><FormTextarea
                  id="purchase-notes"
                  v-model="draft.notes"
                  maxlength="2000"
                  rows="2"
                  :invalid="Boolean(purchaseErrors.notes)"
                  :aria-describedby="purchaseErrors.notes ? 'purchase-notes-error' : undefined"
                />
                <FormFeedback
                  v-if="purchaseErrors.notes"
                  id="purchase-notes-error"
                  :error="purchaseErrors.notes"
                />
              </div>
            </div>
          </details>
        </section>
        <section
          v-if="restock && restockLine"
          class="records-panel procurement-card"
          aria-labelledby="restock-product"
        >
          <h2 id="restock-product">{{ restock.model.brand.name }} · {{ restock.model.name }}</h2>
          <p class="record-hint">
            Talla {{ restock.size }}<template v-if="restock.color"> · {{ restock.color }}</template>
          </p>
          <div class="record-fields procurement-fields">
            <div class="record-field">
              <FormLabel for="restock-quantity" required>Pares recibidos</FormLabel>
              <InputText
                id="restock-quantity"
                v-model="restockLine.quantity"
                inputmode="numeric"
                maxlength="6"
                aria-required="true"
                :invalid="Boolean(restockErrors?.quantity)"
                :aria-describedby="restockErrors?.quantity ? 'restock-quantity-error' : undefined"
                fluid
              />
              <FormFeedback
                v-if="restockErrors?.quantity"
                id="restock-quantity-error"
                :error="restockErrors.quantity"
              />
            </div>
            <div class="record-field">
              <FormLabel for="restock-cost" required
                >Costo por par en {{ inputCurrencyLabel(currency) }}</FormLabel
              >
              <InputText
                id="restock-cost"
                v-model="restockLine.cost"
                inputmode="decimal"
                maxlength="25"
                aria-required="true"
                :invalid="Boolean(restockErrors?.unitCostOriginal)"
                :aria-describedby="
                  restockErrors?.unitCostOriginal || restockCostHint
                    ? 'restock-cost-feedback'
                    : undefined
                "
                fluid
              />
              <FormFeedback
                v-if="restockErrors?.unitCostOriginal || restockCostHint"
                id="restock-cost-feedback"
                :error="restockErrors?.unitCostOriginal"
                :hint="restockCostHint"
              />
            </div>
            <div class="record-field">
              <FormLabel for="restock-price" required>Precio de venta en USD</FormLabel>
              <InputText
                id="restock-price"
                v-model="restockLine.price"
                :readonly="!session.can('variants.update')"
                inputmode="decimal"
                maxlength="19"
                aria-required="true"
                :invalid="Boolean(restockErrors?.salePriceUsd)"
                aria-describedby="restock-price-hint"
                fluid
              />
              <FormFeedback
                id="restock-price-hint"
                :error="restockErrors?.salePriceUsd"
                hint="Se cargó el precio que ya tiene esta talla."
              />
            </div>
          </div>
        </section>
        <template v-else>
          <SizeMatrix
            v-for="(group, index) in draft.groups"
            :key="group.key"
            :model-value="group"
            :index="index"
            :currency="currency"
            :errors="groupErrors[index]"
            @update:model-value="draft.groups[index] = $event"
            :can-remove="draft.groups.length > 1"
            :rates="preview?.lines"
            @remove="draft.groups.splice(index, 1)"
          />
          <Button
            v-if="draft.groups.length < 20"
            type="button"
            label="Agregar otro modelo"
            icon="pi pi-plus"
            outlined
            class="procurement-inline"
            @click="draft.groups.push(createGroup())"
          />
        </template>
      </div>
      <aside
        class="records-panel procurement-card purchase-entry-summary"
        aria-labelledby="purchase-preview"
      >
        <h2 id="purchase-preview">Resumen de la entrada</h2>
        <PurchaseTotals v-if="preview" :totals="preview" :currency="currency" aria-live="polite" />
        <p v-else class="record-hint">
          Calcula los importes para revisar el costo y la tasa aplicada.
        </p>
        <Message v-if="error" severity="error" class="procurement-feedback">{{ error }}</Message>
        <div class="procurement-actions">
          <Button
            type="button"
            outlined
            label="Calcular importes"
            :loading="active === 'preview'"
            :disabled="Boolean(active)"
            @click="calculate"
          />
          <Button
            type="submit"
            :label="id ? 'Guardar borrador' : 'Continuar a recepción'"
            icon="pi pi-save"
            :loading="active === 'save'"
            :disabled="Boolean(active)"
          />
        </div>
        <p class="record-hint">La recepción suma los pares al inventario al confirmar.</p>
      </aside>
    </form>
    <Dialog
      v-model:visible="supplierOpen"
      header="Nuevo proveedor"
      modal
      :draggable="false"
      :closable="!supplierSaving"
      :close-on-escape="!supplierSaving"
      class="record-dialog"
    >
      <form id="add-supplier-form" class="record-form" novalidate @submit.prevent="addSupplier">
        <RecordFields
          v-model="supplierDraft"
          :fields="contactFields"
          :errors="supplierFieldErrors"
          :disabled="supplierSaving"
          prefix="purchase-new-supplier"
        />
        <Message v-if="supplierError" severity="error">{{ supplierError }}</Message>
      </form>
      <template #footer>
        <Button
          type="button"
          label="Cancelar"
          severity="secondary"
          outlined
          :disabled="supplierSaving"
          @click="supplierOpen = false"
        />
        <Button
          type="submit"
          form="add-supplier-form"
          label="Crear proveedor"
          :loading="supplierSaving"
          :disabled="supplierSaving"
        />
      </template>
    </Dialog>
  </AppShell>
</template>
