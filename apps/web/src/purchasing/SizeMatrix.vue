<script setup lang="ts">
import type { InventoryRow, PurchasePreview } from '@max-sport/shared';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Select from 'primevue/select';
import { computed, reactive, ref, watch } from 'vue';
import FormFeedback from '../components/FormFeedback.vue';
import FormLabel from '../components/FormLabel.vue';
import { inputCurrencyLabel } from '../master-data/field-types';
import LookupSelect from '../master-data/LookupSelect.vue';
import { useSessionStore } from '../stores/session';
import { formatMoney } from './form';
import type { GroupFieldErrors, LineFieldErrors, ModelGroup } from './form';
import { getInventory } from './service';

const props = defineProps<{
  index: number;
  currency: string;
  canRemove: boolean;
  rates?: PurchasePreview['lines'];
  errors?: GroupFieldErrors;
}>();
defineEmits<{ remove: [] }>();
const group = defineModel<ModelGroup>({ required: true });
const session = useSessionStore();
const bulk = reactive({ quantity: '', cost: '', price: '' });
const modeOptions = [
  { value: 'existing', label: 'Modelo existente' },
  { value: 'new', label: 'Crear modelo' },
];
const brandOptions = [
  { value: 'existing', label: 'Marca existente' },
  { value: 'new', label: 'Crear marca' },
];
const selectedRows = computed(() => group.value.rows.filter(({ selected }) => selected));
const fieldId = (key: string) => group.value.key + '-' + key;
const modelId = computed(() =>
  group.value.modelMode === 'existing' &&
  session.can('inventory.read') &&
  typeof group.value.modelId === 'string'
    ? group.value.modelId
    : '',
);
const stock = ref<InventoryRow[]>([]);
const stockLoading = ref(false);
const stockError = ref(false);
const stockRetry = ref(0);

watch(
  [modelId, stockRetry],
  async ([id], _, onCleanup) => {
    stock.value = [];
    stockError.value = false;
    stockLoading.value = Boolean(id);
    if (!id) return;

    let current = true;
    onCleanup(() => {
      current = false;
    });
    const rows: InventoryRow[] = [];
    try {
      for (let page = 1; current; page++) {
        const result = await getInventory({ modelId: id, limit: '100', page: String(page) });
        if (!current) return;
        rows.push(...result.items);
        if (!result.items.length || rows.length >= result.total) break;
      }
      if (current) stock.value = rows;
    } catch {
      if (current) stockError.value = true;
    } finally {
      if (current) stockLoading.value = false;
    }
  },
  { immediate: true },
);

const colorKey = (color: string | null) =>
  (color ?? '').normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
const stockBySize = computed(() => {
  const color = colorKey(group.value.color);
  return new Map(
    stock.value.filter((item) => colorKey(item.color) === color).map((item) => [item.size, item]),
  );
});
const sizeOptions = computed(() =>
  group.value.rows.map((row) => ({ row, stock: stockBySize.value.get(row.size) })),
);
const autoPrice = new Map<number, string>();
const autoCost = new Map<number, string>();
const selectedSizesKey = computed(() => selectedRows.value.map(({ size }) => size).join(','));

watch(
  [stockBySize, () => props.currency, selectedSizesKey],
  () => {
    for (const row of group.value.rows) {
      if (!row.selected) {
        if (row.price === autoPrice.get(row.size)) {
          row.price = '';
          autoPrice.delete(row.size);
        }
        if (row.cost === autoCost.get(row.size)) {
          row.cost = '';
          autoCost.delete(row.size);
        }
        continue;
      }
      const item = stockBySize.value.get(row.size);
      if (!row.price.trim() || row.price === autoPrice.get(row.size)) {
        if (item?.salePriceUsd) {
          row.price = item.salePriceUsd;
          autoPrice.set(row.size, item.salePriceUsd);
        } else if (autoPrice.has(row.size)) {
          row.price = '';
          autoPrice.delete(row.size);
        }
      }
      if (!row.cost.trim() || row.cost === autoCost.get(row.size)) {
        if (props.currency === 'USD' && item?.lastCostUsd) {
          row.cost = item.lastCostUsd;
          autoCost.set(row.size, item.lastCostUsd);
        } else if (autoCost.has(row.size)) {
          row.cost = '';
          autoCost.delete(row.size);
        }
      }
    }
  },
  { immediate: true },
);

function lineError(size: number, field: keyof LineFieldErrors) {
  return props.errors?.bySize[size]?.[field];
}

function sizeStockLabel(item: InventoryRow) {
  if (!item.active) return 'Archivada';
  if (item.available === 0) return 'Agotada';
  return item.available === 1 ? '1 disponible' : item.available + ' disponibles';
}

function markAll() {
  const mark = selectedRows.value.length !== group.value.rows.length;
  for (const row of group.value.rows) row.selected = mark;
}

function applyBulk() {
  for (const row of selectedRows.value) {
    if (bulk.quantity.trim()) row.quantity = bulk.quantity;
    if (bulk.cost.trim()) {
      row.cost = bulk.cost;
      autoCost.delete(row.size);
    }
    if (bulk.price.trim()) {
      row.price = bulk.price;
      autoPrice.delete(row.size);
    }
  }
}

function estimate(size: number) {
  return props.rates?.find((line) => line.group === props.index && line.size === size);
}
</script>

<template>
  <section class="records-panel procurement-card" :aria-labelledby="fieldId('heading')">
    <header class="procurement-title-line">
      <h2 :id="fieldId('heading')">Modelo {{ index + 1 }}</h2>
      <Button
        v-if="canRemove"
        type="button"
        label="Quitar modelo"
        severity="secondary"
        text
        @click="$emit('remove')"
      />
    </header>
    <div class="record-fields procurement-fields">
      <div class="record-field">
        <label :id="fieldId('mode-label')" :for="fieldId('mode')">Origen del modelo</label>
        <Select
          v-model="group.modelMode"
          :input-id="fieldId('mode')"
          :aria-labelledby="fieldId('mode-label')"
          :options="modeOptions"
          option-label="label"
          option-value="value"
          fluid
        />
      </div>
      <div v-if="group.modelMode === 'existing'" class="record-field">
        <FormLabel :id="fieldId('model-label')" :for="fieldId('model')" required
          >Marca y modelo</FormLabel
        >
        <LookupSelect
          :id="fieldId('model')"
          v-model="group.modelId"
          :labelled-by="fieldId('model-label')"
          :described-by="errors?.model ? fieldId('model-error') : undefined"
          :invalid="Boolean(errors?.model)"
          resource="models"
          required
        />
        <FormFeedback v-if="errors?.model" :id="fieldId('model-error')" :error="errors.model" />
      </div>
      <template v-else>
        <div class="record-field">
          <FormLabel :for="fieldId('name')" required>Nombre del modelo</FormLabel>
          <InputText
            :id="fieldId('name')"
            v-model="group.modelName"
            maxlength="140"
            aria-required="true"
            :invalid="Boolean(errors?.model)"
            :aria-describedby="errors?.model ? fieldId('model-error') : undefined"
            fluid
          />
          <FormFeedback v-if="errors?.model" :id="fieldId('model-error')" :error="errors.model" />
        </div>
        <div class="record-field">
          <label :id="fieldId('brand-mode-label')" :for="fieldId('brand-mode')"
            >Origen de la marca</label
          >
          <Select
            v-model="group.brandMode"
            :input-id="fieldId('brand-mode')"
            :aria-labelledby="fieldId('brand-mode-label')"
            :options="brandOptions"
            option-label="label"
            option-value="value"
            fluid
          />
        </div>
        <div class="record-field">
          <FormLabel :id="fieldId('brand-label')" :for="fieldId('brand')" required>Marca</FormLabel>
          <LookupSelect
            v-if="group.brandMode === 'existing'"
            :id="fieldId('brand')"
            v-model="group.brandId"
            :labelled-by="fieldId('brand-label')"
            :described-by="errors?.brand ? fieldId('brand-error') : undefined"
            :invalid="Boolean(errors?.brand)"
            resource="brands"
            required
          />
          <InputText
            v-else
            :id="fieldId('brand')"
            v-model="group.brandName"
            maxlength="120"
            aria-required="true"
            :invalid="Boolean(errors?.brand)"
            :aria-describedby="errors?.brand ? fieldId('brand-error') : undefined"
            fluid
          />
          <FormFeedback v-if="errors?.brand" :id="fieldId('brand-error')" :error="errors.brand" />
        </div>
      </template>
      <div class="record-field">
        <label :for="fieldId('color')">Color (opcional)</label>
        <InputText
          :id="fieldId('color')"
          v-model="group.color"
          maxlength="80"
          :invalid="Boolean(errors?.color)"
          :aria-describedby="errors?.color ? fieldId('color-error') : undefined"
          fluid
        />
        <FormFeedback v-if="errors?.color" :id="fieldId('color-error')" :error="errors.color" />
      </div>
    </div>

    <div class="size-section">
      <div class="procurement-title-line">
        <h3 :id="fieldId('sizes-heading')">Tallas y cantidades</h3>
        <Button
          type="button"
          size="small"
          severity="secondary"
          text
          :label="selectedRows.length === group.rows.length ? 'Desmarcar todas' : 'Marcar todas'"
          @click="markAll"
        />
      </div>
      <div class="size-prompt">
        <p class="record-hint">
          {{ selectedRows.length }} de {{ group.rows.length }} tallas marcadas
        </p>
        <p v-if="stockLoading" class="record-hint" role="status">Consultando existencias…</p>
        <p v-else-if="stockError" class="record-hint" role="status">
          Existencias no disponibles.
          <button type="button" class="inline-action" @click="stockRetry++">Reintentar</button>
        </p>
        <p v-else-if="modelId && !stockBySize.size" class="record-hint" role="status">
          Sin tallas registradas para esta combinación.
        </p>
      </div>
      <FormFeedback v-if="errors?.lines" :id="fieldId('lines-error')" :error="errors.lines" />
      <div class="size-options" role="group" :aria-labelledby="fieldId('sizes-heading')">
        <div
          v-for="{ row, stock: item } in sizeOptions"
          :key="row.size"
          class="size-option"
          :class="{ 'size-option-selected': row.selected }"
        >
          <input
            :id="fieldId('size-' + row.size)"
            v-model="row.selected"
            type="checkbox"
            :aria-describedby="item || row.selected ? fieldId('size-note-' + row.size) : undefined"
          />
          <label :for="fieldId('size-' + row.size)">{{ row.size }}</label>
          <i v-if="row.selected" class="pi pi-check size-option-check" aria-hidden="true" />
          <div :id="fieldId('size-note-' + row.size)" class="size-option-meta">
            <small
              v-if="item"
              :class="{ 'size-option-out': !item.active || item.available === 0 }"
              >{{ sizeStockLabel(item) }}</small
            >
            <small v-if="row.selected" class="size-option-quantity">
              {{ row.quantity ? row.quantity + ' a ingresar' : 'Sin cantidad' }}
            </small>
          </div>
        </div>
      </div>
    </div>

    <div v-if="selectedRows.length" class="matrix-bulk">
      <h3>Valores compartidos</h3>
      <div class="matrix-bulk-fields">
        <div class="record-field">
          <label :for="fieldId('bulk-quantity')">Cantidad común</label>
          <InputText
            :id="fieldId('bulk-quantity')"
            v-model="bulk.quantity"
            inputmode="numeric"
            fluid
          />
        </div>
        <div class="record-field">
          <label :for="fieldId('bulk-cost')">
            Costo unitario común{{ currency ? ' (' + inputCurrencyLabel(currency) + ')' : '' }}
          </label>
          <InputText :id="fieldId('bulk-cost')" v-model="bulk.cost" inputmode="decimal" fluid />
        </div>
        <div class="record-field">
          <label :for="fieldId('bulk-price')">Precio común en USD</label>
          <InputText :id="fieldId('bulk-price')" v-model="bulk.price" inputmode="decimal" fluid />
        </div>
        <Button
          type="button"
          outlined
          size="small"
          label="Aplicar a marcadas"
          :disabled="!selectedRows.length"
          @click="applyBulk"
        />
      </div>
    </div>

    <ul
      v-if="selectedRows.length"
      class="size-entry-list"
      role="list"
      aria-label="Tallas seleccionadas"
    >
      <li v-for="row in selectedRows" :key="row.size">
        <div class="size-entry-row" role="group" :aria-labelledby="fieldId('entry-' + row.size)">
          <h4 :id="fieldId('entry-' + row.size)">Talla {{ row.size }}</h4>
          <div class="record-field">
            <FormLabel :for="fieldId('quantity-' + row.size)" required>
              Cantidad <span class="sr-only">talla {{ row.size }}</span>
            </FormLabel>
            <InputText
              :id="fieldId('quantity-' + row.size)"
              v-model="row.quantity"
              inputmode="numeric"
              maxlength="6"
              aria-required="true"
              :invalid="Boolean(lineError(row.size, 'quantity'))"
              :aria-describedby="
                lineError(row.size, 'quantity') ? fieldId('quantity-error-' + row.size) : undefined
              "
              fluid
            />
            <FormFeedback
              v-if="lineError(row.size, 'quantity')"
              :id="fieldId('quantity-error-' + row.size)"
              :error="lineError(row.size, 'quantity')"
            />
          </div>
          <div class="record-field">
            <FormLabel :for="fieldId('cost-' + row.size)" required>
              Costo unitario <span class="sr-only">talla {{ row.size }}</span> ({{
                inputCurrencyLabel(currency)
              }})
            </FormLabel>
            <InputText
              :id="fieldId('cost-' + row.size)"
              v-model="row.cost"
              inputmode="decimal"
              maxlength="25"
              aria-required="true"
              :invalid="Boolean(lineError(row.size, 'unitCostOriginal'))"
              :aria-describedby="
                lineError(row.size, 'unitCostOriginal')
                  ? fieldId('cost-error-' + row.size)
                  : undefined
              "
              fluid
            />
            <FormFeedback
              v-if="lineError(row.size, 'unitCostOriginal')"
              :id="fieldId('cost-error-' + row.size)"
              :error="lineError(row.size, 'unitCostOriginal')"
            />
          </div>
          <div class="record-field">
            <FormLabel :for="fieldId('price-' + row.size)" required>
              Precio USD <span class="sr-only">talla {{ row.size }}</span>
            </FormLabel>
            <InputText
              :id="fieldId('price-' + row.size)"
              v-model="row.price"
              inputmode="decimal"
              maxlength="19"
              aria-required="true"
              :invalid="Boolean(lineError(row.size, 'salePriceUsd'))"
              :aria-describedby="
                lineError(row.size, 'salePriceUsd') ? fieldId('price-error-' + row.size) : undefined
              "
              fluid
            />
            <FormFeedback
              v-if="lineError(row.size, 'salePriceUsd')"
              :id="fieldId('price-error-' + row.size)"
              :error="lineError(row.size, 'salePriceUsd')"
            />
          </div>
          <p v-if="estimate(row.size)" class="size-entry-estimate">
            Total talla {{ row.size }} ·
            {{ formatMoney(estimate(row.size)?.totalOriginal, inputCurrencyLabel(currency)) }}
            <template v-if="estimate(row.size)?.totalUsd">
              <template v-if="currency !== 'USD'">
                · {{ formatMoney(estimate(row.size)?.totalUsd, 'USD') }}
              </template>
              · {{ formatMoney(estimate(row.size)?.unitCostUsd, 'USD/par') }}
            </template>
          </p>
        </div>
      </li>
    </ul>
  </section>
</template>
