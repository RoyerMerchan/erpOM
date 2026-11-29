<script setup lang="ts">
import { contactInput, saleInput } from '@max-sport/shared';
import type { ConfirmSaleInput, InventoryRow, SalePreview } from '@max-sport/shared';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import TablePagination from '../components/TablePagination.vue';
import FormTextarea from '../components/FormTextarea.vue';
import { useConfirm } from 'primevue/useconfirm';
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { cartTotal } from '../after-sale/form';
import { ApiRequestError } from '../api';
import AppShell from '../components/AppShell.vue';
import PageHeading from '../components/PageHeading.vue';
import SectionLinks from '../components/SectionLinks.vue';
import TableAction from '../components/TableAction.vue';
import TableSearch from '../components/TableSearch.vue';
import type { FieldValue } from '../master-data/field-types';
import { fieldIssueMessages, inputCurrencyLabel } from '../master-data/field-types';
import FormFeedback from '../components/FormFeedback.vue';
import FormLabel from '../components/FormLabel.vue';
import LookupSelect from '../master-data/LookupSelect.vue';
import { saveRecord } from '../master-data/service';
import { usePagedList } from '../master-data/usePagedList';
import { decimalText, failureMessage, formatMoney, operationKey } from '../purchasing/form';
import { getInventory } from '../purchasing/service';
import DiscountFields from '../sales/DiscountFields.vue';
import {
  discountDraft,
  discountInput,
  isStartedTender,
  tenderDraft,
  tenderInput,
} from '../sales/form';
import type { DiscountDraft } from '../sales/form';
import OperatorSelect from '../sales/OperatorSelect.vue';
import { postSale, previewSale } from '../sales/service';
import TenderFields from '../sales/TenderFields.vue';
import UsdRateField from '../sales/UsdRateField.vue';
import { useSessionStore } from '../stores/session';

type CartLine = { product: InventoryRow; quantity: string; discount: DiscountDraft };
const session = useSessionStore();
const router = useRouter();
const confirm = useConfirm();
const {
  items: results,
  total,
  page,
  limit,
  loading: searching,
  error: searchError,
  load,
} = usePagedList(getInventory);
limit.value = 12;
const search = ref('');
const size = ref('');
const catalogFilters = ref({ q: '', size: '' });
const cart = ref<CartLine[]>([]);
const customerId = ref<FieldValue>(null);
const sellerId = ref<string | null>(null);
const notes = ref('');
const globalDiscount = ref(discountDraft());
const payments = ref([tenderDraft()]);
const change = ref<ReturnType<typeof tenderDraft> | null>(null);
const displayCurrency = ref<FieldValue>('USD');
const displayRate = ref('');
const quote = ref<{ data: SalePreview; input: string }>();
const attempt = ref<ConfirmSaleInput>();
const newOperation = operationKey();
const quoting = ref(false);
const confirming = ref(false);
const error = ref('');
const customerDialog = ref(false);
const newCustomer = reactive({ name: '', document: '', phone: '' });
const savingCustomer = ref(false);
const customerError = ref('');
const customerFieldErrors = ref<Record<string, string>>({});
const pairCount = computed(() =>
  cart.value.reduce((count, item) => count + (Number(item.quantity) || 0), 0),
);

const sale = computed(() =>
  saleInput.safeParse({
    customerId: customerId.value,
    sellerId: sellerId.value,
    notes: notes.value,
    items: cart.value.map(({ product, quantity, discount }) => ({
      variantId: product.id,
      quantity: Number(quantity),
      discount: discountInput(discount),
    })),
    globalDiscount: discountInput(globalDiscount.value),
    payments: payments.value.filter(isStartedTender).map(tenderInput),
    change: change.value ? tenderInput(change.value) : null,
    displayQuote:
      displayCurrency.value === 'USD'
        ? null
        : {
            currencyCode: displayCurrency.value,
            unitsPerUsd: decimalText(displayRate.value) || null,
          },
  }),
);
const currentQuote = computed(() =>
  sale.value.success && quote.value?.input === JSON.stringify(sale.value.data)
    ? quote.value.data
    : undefined,
);
const estimatedSubtotal = computed(() =>
  cartTotal(cart.value.map(({ product, quantity }) => ({ row: product, quantity }))),
);
const quotedPayments = computed(() => {
  const entries = currentQuote.value?.tenders.filter(({ kind }) => kind === 'PAYMENT') ?? [];
  return new Map(
    payments.value.filter(isStartedTender).map(({ key }, index) => [key, entries[index]]),
  );
});
const quotedChange = computed(() =>
  currentQuote.value?.tenders.find(({ kind }) => kind === 'CHANGE'),
);

function fetchProducts(nextPage = 1) {
  const { q, size: selectedSize } = catalogFilters.value;
  return load({ stock: 'AVAILABLE', q, ...(selectedSize ? { size: selectedSize } : {}) }, nextPage);
}

function searchProducts() {
  catalogFilters.value = { q: search.value.trim(), size: size.value };
  void fetchProducts();
}

function quantityOf(id: string) {
  return Number(cart.value.find(({ product }) => product.id === id)?.quantity ?? 0);
}

function addProduct(product: InventoryRow) {
  error.value = '';
  const line = cart.value.find((item) => item.product.id === product.id);
  if (line) {
    line.quantity = String((Number(line.quantity) || 0) + 1);
    line.product = product;
  } else {
    cart.value.push({ product, quantity: '1', discount: discountDraft() });
  }
}

async function calculate() {
  if (quoting.value || attempt.value) return;
  error.value = '';
  if (!sale.value.success) {
    error.value = sale.value.error.issues[0]?.message ?? 'Revisa los datos de la venta.';
    return;
  }
  const input = sale.value.data;
  const fingerprint = JSON.stringify(input);
  quoting.value = true;
  try {
    quote.value = { data: await previewSale(input), input: fingerprint };
  } catch (failure) {
    quote.value = undefined;
    error.value = failureMessage(failure, 'No se pudo calcular la venta.');
    void fetchProducts(page.value);
  } finally {
    quoting.value = false;
  }
}

async function confirmSale() {
  if (confirming.value) return;
  if (!attempt.value) {
    if (!sale.value.success || !currentQuote.value?.ready) return;
    const body = { quoteDigest: currentQuote.value.quoteDigest, sale: sale.value.data };
    attempt.value = { ...body, operationId: newOperation(body) };
  }
  error.value = '';
  confirming.value = true;
  try {
    const saved = await postSale(attempt.value);
    await router.replace({ name: 'sale-detail', params: { id: saved.id } });
  } catch (failure) {
    if (
      failure instanceof ApiRequestError &&
      failure.status &&
      failure.status < 500 &&
      failure.status !== 201
    ) {
      attempt.value = undefined;
      quote.value = undefined;
      error.value = failure.message;
      void fetchProducts(page.value);
    } else {
      error.value =
        'No se pudo comprobar el resultado de la venta. Reintenta la misma confirmación.';
    }
  } finally {
    confirming.value = false;
  }
}

function requestConfirmation() {
  if (attempt.value) {
    void confirmSale();
    return;
  }
  const calculated = currentQuote.value;
  if (!calculated?.ready) return;
  confirm.require({
    header: 'Confirmar venta',
    message:
      'Se registrará una venta por ' +
      formatMoney(calculated.totalUsd, 'USD') +
      ' y se descontarán ' +
      pairCount.value +
      ' pares del inventario.',
    rejectLabel: 'Volver al carrito',
    acceptLabel: 'Registrar venta',
    accept: () => void confirmSale(),
  });
}

function openCustomer() {
  Object.assign(newCustomer, { name: '', document: '', phone: '' });
  customerError.value = '';
  customerFieldErrors.value = {};
  customerDialog.value = true;
}

async function createCustomer() {
  if (savingCustomer.value) return;
  customerError.value = '';
  customerFieldErrors.value = {};
  const input = contactInput.safeParse({ ...newCustomer, email: null, address: null, notes: null });
  if (!input.success) {
    customerFieldErrors.value = fieldIssueMessages(input.error.issues);
    customerError.value = input.error.issues.find(({ path }) => !path.length)?.message ?? '';
    return;
  }
  savingCustomer.value = true;
  try {
    const saved = await saveRecord('customers', null, input.data);
    customerId.value = saved.id;
    customerDialog.value = false;
  } catch (failure) {
    customerError.value = failureMessage(failure, 'No se pudo guardar el cliente.');
  } finally {
    savingCustomer.value = false;
  }
}

onMounted(() => void fetchProducts());
</script>

<template>
  <AppShell>
    <header class="module-heading pos-heading">
      <PageHeading title="Punto de venta" />
    </header>
    <SectionLinks />

    <div class="pos-layout pos-workspace">
      <section class="sale-panel pos-catalog" aria-labelledby="pos-products">
        <header class="sale-panel-header">
          <h2 id="pos-products">Productos disponibles</h2>
          <a v-if="cart.length" href="#pos-checkout" class="inline-action pos-cart-shortcut">
            Ver carrito · {{ pairCount }} {{ pairCount === 1 ? 'par' : 'pares' }}
          </a>
        </header>
        <form class="pos-search" role="search" @submit.prevent="searchProducts">
          <div class="field">
            <label for="pos-search">Modelo, marca o SKU</label>
            <TableSearch
              id="pos-search"
              v-model="search"
              type="search"
              maxlength="100"
              placeholder="Buscar productos"
            />
          </div>
          <div class="field">
            <label for="pos-size">Talla</label>
            <select id="pos-size" v-model="size" class="sale-native-select">
              <option value="">Todas</option>
              <option v-for="n in 17" :key="n" :value="String(n + 27)">{{ n + 27 }}</option>
            </select>
          </div>
          <Button type="submit" label="Buscar" severity="secondary" outlined :loading="searching" />
        </form>

        <Message v-if="searchError" severity="error">
          {{ searchError }}
          <button type="button" class="inline-action" @click="fetchProducts(page)">
            Reintentar
          </button>
        </Message>
        <p v-else-if="searching && !results.length" class="sale-muted" role="status">
          Cargando productos…
        </p>
        <p v-else-if="!results.length" class="sale-empty">
          No hay variantes disponibles para esta búsqueda.
        </p>
        <div v-else class="pos-results" :aria-busy="searching">
          <article v-for="product in results" :key="product.id" class="pos-product">
            <div class="pos-product-info">
              <strong>{{ product.modelName }}</strong>
              <span
                >{{ product.brandName
                }}<template v-if="product.color"> · {{ product.color }}</template></span
              >
              <small class="pos-product-sku">{{ product.sku }}</small>
              <div class="pos-product-stock">
                <span class="pos-size">Talla {{ product.size }}</span>
                <span class="sale-muted"
                  >{{ product.available }}
                  {{ product.available === 1 ? 'disponible' : 'disponibles' }}</span
                >
              </div>
            </div>
            <div class="pos-product-action">
              <strong>{{ formatMoney(product.salePriceUsd, 'USD') }}</strong>
              <Button
                type="button"
                label="Agregar"
                icon="pi pi-plus"
                size="small"
                severity="secondary"
                outlined
                :aria-label="'Agregar ' + product.modelName + ', talla ' + product.size"
                :disabled="
                  !!attempt ||
                  searching ||
                  quantityOf(product.id) >= product.available ||
                  (cart.length >= 100 && quantityOf(product.id) === 0)
                "
                @click="addProduct(product)"
              />
            </div>
          </article>
        </div>
        <TablePagination
          v-if="total > 0"
          :rows="limit"
          :first="(page - 1) * limit"
          :total-records="total"
          @page="fetchProducts($event.page + 1)"
        />
      </section>

      <section id="pos-checkout" class="sale-panel pos-checkout" aria-labelledby="pos-cart">
        <header class="sale-panel-header">
          <h2 id="pos-cart">Carrito</h2>
          <span class="sale-count" aria-live="polite"
            >{{ pairCount }} {{ pairCount === 1 ? 'par' : 'pares' }}</span
          >
        </header>
        <fieldset :disabled="!!attempt" :inert="!!attempt" class="pos-edit">
          <div v-if="session.can('customers.read')" class="field pos-customer">
            <label id="pos-customer-label" for="pos-customer">Cliente</label>
            <div class="pos-customer-controls">
              <LookupSelect
                id="pos-customer"
                v-model="customerId"
                labelled-by="pos-customer-label"
                resource="customers"
                clearable
                placeholder="Consumidor final"
              />
              <button
                v-if="session.can('customers.create')"
                type="button"
                class="inline-action"
                @click="openCustomer"
              >
                Crear cliente
              </button>
            </div>
          </div>

          <p v-if="!cart.length" class="sale-empty">Agrega una talla disponible para empezar.</p>
          <template v-else>
            <div class="pos-lines">
              <article v-for="(line, index) in cart" :key="line.product.id" class="pos-line">
                <div class="pos-cart-row">
                  <div class="pos-product-info">
                    <strong>{{ line.product.modelName }}</strong>
                    <small
                      >{{ line.product.brandName
                      }}<template v-if="line.product.color">
                        · {{ line.product.color }}</template
                      ></small
                    >
                    <small>Talla {{ line.product.size }} · {{ line.product.sku }}</small>
                  </div>
                  <div class="field pos-quantity">
                    <label :for="'qty-' + line.product.id">Cantidad</label>
                    <InputText
                      :id="'qty-' + line.product.id"
                      v-model="line.quantity"
                      inputmode="numeric"
                      maxlength="6"
                      fluid
                    />
                  </div>
                  <div class="pos-line-price">
                    <strong>{{
                      formatMoney(
                        currentQuote?.items[index]?.netUsd ?? line.product.salePriceUsd,
                        'USD',
                      )
                    }}</strong>
                    <small class="sale-muted">
                      <template v-if="currentQuote"
                        >{{ formatMoney(currentQuote.items[index]?.unitPriceUsd, 'USD') }} /
                        par</template
                      >
                      <template v-else>Por par</template>
                    </small>
                  </div>
                  <TableAction
                    icon="pi-trash"
                    :label="'Quitar ' + line.product.modelName + ', talla ' + line.product.size"
                    @click="cart.splice(index, 1)"
                  />
                </div>
                <details v-if="session.can('sales.discount')" class="pos-line-discount">
                  <summary>
                    Descuento de línea<span v-if="line.discount.kind !== 'NONE'"> aplicado</span>
                  </summary>
                  <DiscountFields :id="'discount-' + line.product.id" v-model="line.discount" />
                </details>
              </article>
            </div>

            <details v-if="session.can('sales.discount')" class="pos-section">
              <summary>
                Descuento de toda la venta<span v-if="globalDiscount.kind !== 'NONE'">
                  aplicado</span
                >
              </summary>
              <DiscountFields id="pos-global-discount" v-model="globalDiscount" />
            </details>
            <details class="pos-section">
              <summary>Moneda para mostrar el total</summary>
              <div class="sale-fields">
                <div class="field">
                  <label id="pos-display-currency-label" for="pos-display-currency">Moneda</label>
                  <LookupSelect
                    id="pos-display-currency"
                    v-model="displayCurrency"
                    labelled-by="pos-display-currency-label"
                    resource="currencies"
                    @update:model-value="displayRate = ''"
                  />
                </div>
                <UsdRateField
                  v-if="typeof displayCurrency === 'string' && displayCurrency !== 'USD'"
                  id="pos-display-rate"
                  :currency="displayCurrency"
                  v-model="displayRate"
                />
              </div>
            </details>
            <details class="pos-section">
              <summary>Vendedor y notas</summary>
              <div class="pos-extra-fields">
                <div class="field">
                  <label id="pos-seller-label" for="pos-seller">Vendedor</label>
                  <OperatorSelect
                    v-if="session.can('sales.assign')"
                    id="pos-seller"
                    v-model="sellerId"
                    labelled-by="pos-seller-label"
                    :placeholder="session.user?.displayName ?? 'Vendedor actual'"
                  />
                  <InputText
                    v-else
                    id="pos-seller"
                    :model-value="session.user?.displayName"
                    readonly
                    fluid
                  />
                </div>
                <div class="field">
                  <label for="pos-notes">Notas de la venta</label>
                  <FormTextarea id="pos-notes" v-model="notes" rows="2" maxlength="2000" />
                </div>
              </div>
            </details>

            <section class="pos-tenders" aria-labelledby="pos-payments">
              <header class="sale-panel-header">
                <h3 id="pos-payments">Cobros</h3>
                <Button
                  type="button"
                  label="Agregar cobro"
                  icon="pi pi-plus"
                  size="small"
                  severity="secondary"
                  outlined
                  :disabled="payments.length >= 20"
                  @click="payments.push(tenderDraft())"
                />
              </header>
              <div v-for="(payment, index) in payments" :key="payment.key" class="pos-tender">
                <header class="sale-panel-header">
                  <strong>Cobro {{ index + 1 }}</strong>
                  <TableAction
                    icon="pi-times"
                    :label="'Quitar cobro ' + (index + 1)"
                    @click="payments.splice(index, 1)"
                  />
                </header>
                <TenderFields
                  v-model="payments[index]!"
                  show-method
                  :quote="quotedPayments.get(payment.key)"
                />
              </div>
              <div v-if="change" class="pos-tender">
                <header class="sale-panel-header">
                  <strong>Vuelto entregado</strong>
                  <TableAction icon="pi-times" label="Quitar vuelto" @click="change = null" />
                </header>
                <TenderFields v-model="change" change show-method :quote="quotedChange" />
              </div>
              <Button
                v-else
                type="button"
                label="Registrar vuelto"
                icon="pi pi-undo"
                severity="secondary"
                text
                size="small"
                @click="change = tenderDraft()"
              />
            </section>
          </template>
        </fieldset>

        <template v-if="cart.length">
          <div v-if="currentQuote" class="pos-checkout-footer">
            <div class="sale-totals" aria-live="polite">
              <dl>
                <div>
                  <dt>Subtotal</dt>
                  <dd>{{ formatMoney(currentQuote.subtotalUsd, 'USD') }}</dd>
                </div>
                <div>
                  <dt>Descuentos</dt>
                  <dd>{{ formatMoney(currentQuote.discountUsd, 'USD') }}</dd>
                </div>
                <div v-if="currentQuote.localTotal">
                  <dt>
                    Equivalente en {{ inputCurrencyLabel(currentQuote.localTotal.currencyCode) }}
                  </dt>
                  <dd>
                    {{
                      formatMoney(
                        currentQuote.localTotal.amount,
                        inputCurrencyLabel(currentQuote.localTotal.currencyCode),
                      )
                    }}
                  </dd>
                </div>
                <div>
                  <dt>Total recibido</dt>
                  <dd>{{ formatMoney(currentQuote.tenderedUsd, 'USD') }}</dd>
                </div>
                <div v-if="currentQuote.changeDueUsd !== '0.00'" class="pos-settlement">
                  <dt>Vuelto necesario</dt>
                  <dd>{{ formatMoney(currentQuote.changeDueUsd, 'USD') }}</dd>
                </div>
                <div v-if="currentQuote.changeUsd !== '0.00'">
                  <dt>Vuelto ingresado</dt>
                  <dd>{{ formatMoney(currentQuote.changeUsd, 'USD') }}</dd>
                </div>
                <div v-if="currentQuote.changeUsd !== '0.00'">
                  <dt>Cobro después del vuelto</dt>
                  <dd>{{ formatMoney(currentQuote.netCollectedUsd, 'USD') }}</dd>
                </div>
                <div :class="{ 'pos-settlement': currentQuote.balanceDueUsd !== '0.00' }">
                  <dt>Falta cobrar</dt>
                  <dd>{{ formatMoney(currentQuote.balanceDueUsd, 'USD') }}</dd>
                </div>
              </dl>
              <details
                v-if="
                  currentQuote.cogsUsd !== undefined || currentQuote.grossProfitUsd !== undefined
                "
                class="pos-section"
              >
                <summary>Ver costo y ganancia</summary>
                <dl>
                  <div v-if="currentQuote.cogsUsd !== undefined">
                    <dt>Costo estimado</dt>
                    <dd>{{ formatMoney(currentQuote.cogsUsd, 'USD') }}</dd>
                  </div>
                  <div v-if="currentQuote.grossProfitUsd !== undefined">
                    <dt>Ganancia bruta estimada</dt>
                    <dd>{{ formatMoney(currentQuote.grossProfitUsd, 'USD') }}</dd>
                  </div>
                </dl>
              </details>
              <p v-if="!currentQuote.ready" class="sale-muted">
                Completa el cobro y el vuelto para confirmar.
              </p>
            </div>
          </div>
          <div class="pos-action-bar">
            <Message v-if="error" severity="error" class="pos-action-feedback">{{ error }}</Message>
            <p v-else-if="!currentQuote" class="sale-muted pos-action-feedback" role="status">
              {{
                quote
                  ? 'Los datos cambiaron. Vuelve a calcular la venta.'
                  : 'Calcula la venta para comprobar el cobro.'
              }}
            </p>
            <dl class="pos-running-total" aria-live="polite">
              <div v-if="currentQuote">
                <dt>Total de la venta</dt>
                <dd>{{ formatMoney(currentQuote.totalUsd, 'USD') }}</dd>
              </div>
              <div v-else>
                <dt>Subtotal estimado</dt>
                <dd>{{ formatMoney(estimatedSubtotal, 'USD') }}</dd>
              </div>
            </dl>
            <div class="pos-finish-actions">
              <Button
                type="button"
                label="Calcular venta"
                icon="pi pi-calculator"
                severity="secondary"
                outlined
                :loading="quoting"
                :disabled="!!attempt"
                @click="calculate"
              />
              <Button
                type="button"
                :label="attempt && !confirming ? 'Reintentar confirmación' : 'Confirmar venta'"
                icon="pi pi-check"
                class="sale-primary"
                :loading="confirming"
                :disabled="quoting || (!attempt && !currentQuote?.ready)"
                @click="requestConfirmation"
              />
            </div>
          </div>
        </template>
      </section>
    </div>

    <Dialog
      v-model:visible="customerDialog"
      modal
      header="Crear cliente"
      :style="{ width: 'min(92vw, 26rem)' }"
      :closable="!savingCustomer"
      :close-on-escape="!savingCustomer"
      :draggable="false"
    >
      <form id="pos-add-customer-form" class="sale-customer-form" @submit.prevent="createCustomer">
        <div class="field">
          <FormLabel for="pos-new-customer" required>Nombre</FormLabel>
          <InputText
            id="pos-new-customer"
            v-model="newCustomer.name"
            maxlength="160"
            :disabled="savingCustomer"
            :invalid="Boolean(customerFieldErrors.name)"
            :aria-describedby="customerFieldErrors.name ? 'pos-customer-name-error' : undefined"
            required
            fluid
            @invalid.prevent="customerFieldErrors.name = 'Ingresa el nombre del cliente.'"
          />
          <FormFeedback id="pos-customer-name-error" :error="customerFieldErrors.name" />
        </div>
        <div class="field">
          <label for="pos-new-document">Documento</label>
          <InputText
            id="pos-new-document"
            v-model="newCustomer.document"
            maxlength="60"
            :disabled="savingCustomer"
            :invalid="Boolean(customerFieldErrors.document)"
            :aria-describedby="
              customerFieldErrors.document ? 'pos-customer-document-error' : undefined
            "
            fluid
          />
          <FormFeedback
            v-if="customerFieldErrors.document"
            id="pos-customer-document-error"
            :error="customerFieldErrors.document"
          />
        </div>
        <div class="field">
          <label for="pos-new-phone">Teléfono</label>
          <InputText
            id="pos-new-phone"
            v-model="newCustomer.phone"
            type="tel"
            maxlength="60"
            :disabled="savingCustomer"
            :invalid="Boolean(customerFieldErrors.phone)"
            :aria-describedby="customerFieldErrors.phone ? 'pos-customer-phone-error' : undefined"
            fluid
          />
          <FormFeedback
            v-if="customerFieldErrors.phone"
            id="pos-customer-phone-error"
            :error="customerFieldErrors.phone"
          />
        </div>
        <Message v-if="customerError" severity="error">{{ customerError }}</Message>
      </form>
      <template #footer>
        <Button
          type="button"
          label="Cancelar"
          severity="secondary"
          outlined
          :disabled="savingCustomer"
          @click="customerDialog = false"
        />
        <Button
          type="submit"
          form="pos-add-customer-form"
          label="Guardar y seleccionar"
          :loading="savingCustomer"
          :disabled="savingCustomer"
        />
      </template>
    </Dialog>
  </AppShell>
</template>
