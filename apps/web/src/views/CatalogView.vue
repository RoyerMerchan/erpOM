<script setup lang="ts">
import { currencyCodeSchema, resourcePermission } from '@max-sport/shared';
import type { ResourceKey } from '@max-sport/shared';
import Avatar from 'primevue/avatar';
import Button from 'primevue/button';
import Column from 'primevue/column';
import ErpDataTable from '../components/ErpDataTable.vue';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ApiRequestError } from '../api';
import AppShell from '../components/AppShell.vue';
import ChangePasswordForm from '../components/ChangePasswordForm.vue';
import PageHeading from '../components/PageHeading.vue';
import SectionLinks from '../components/SectionLinks.vue';
import TableAction from '../components/TableAction.vue';
import TableSearch from '../components/TableSearch.vue';
import { initialsFor } from '../components/identity';
import FinanceAccountBalances from '../finance/FinanceAccountBalances.vue';
import {
  fieldIssueMessages,
  formPayload,
  nestedRow,
  textField,
  timeLabel,
} from '../master-data/field-types';
import type { FormValues } from '../master-data/field-types';
import RecordFields from '../master-data/RecordFields.vue';
import { catalogs, editorFields, initialForm } from '../master-data/resources';
import { listRecords, recordStatus, saveRecord } from '../master-data/service';
import type { ResourceRow } from '../master-data/service';
import { usePagedList } from '../master-data/usePagedList';
import { formatMoney } from '../purchasing/form';
import { useSessionStore } from '../stores/session';

const props = defineProps<{ resource: ResourceKey }>();
const session = useSessionStore();
const toast = useToast();
const confirm = useConfirm();
const catalog = computed(() => catalogs[props.resource]);
const productCatalog = computed(() => ['variants', 'models', 'brands'].includes(props.resource));
const tableColumns = computed(() =>
  productCatalog.value
    ? catalog.value.columns.filter(
        ({ key }) => key !== 'brand' && (props.resource !== 'variants' || key !== 'color'),
      )
    : catalog.value.columns,
);
const list = usePagedList((filters) => listRecords(props.resource, filters));
const { items, total, page, limit, loading, error } = list;
const route = useRoute();
const query = route.query.q;
const search = ref(
  props.resource === 'variants' && typeof query === 'string' ? query.slice(0, 120) : '',
);
const searchApplied = ref(search.value.trim());
const status = ref('all');
const currency = ref('');
const balancesRevision = ref(0);
const currencies = [
  { value: '', label: 'Todas las monedas' },
  ...currencyCodeSchema.options.map((code) => ({ value: code, label: code })),
];
const statuses = [
  { value: 'all', label: 'Todos los estados' },
  { value: 'active', label: props.resource === 'rates' ? 'Disponibles' : 'Activos' },
  { value: 'archived', label: props.resource === 'users' ? 'Inactivos' : 'Archivados' },
];

const editing = ref<ResourceRow | null>(null);
const detail = ref<ResourceRow | null>(null);
const editorVisible = ref(false);
const editingPassword = ref(false);
const detailVisible = ref(false);
const draft = ref<FormValues>({});
const fields = computed(() => editorFields(props.resource, editing.value, session.user?.id));
const formErrors = ref<Record<string, string>>({});
const saveError = ref('');
const saving = ref(false);
const changingStatus = ref<string>();
const moneyFilter = computed(() => ['rates', 'accounts'].includes(props.resource));
const mayCreate = computed(() => session.can(resourcePermission(props.resource, 'create')));
const mayUpdate = computed(() => session.can(resourcePermission(props.resource, 'update')));
const mayArchive = computed(() => session.can(resourcePermission(props.resource, 'archive')));
const editingOwnAccount = computed(
  () =>
    props.resource === 'users' && editing.value !== null && editing.value.id === session.user?.id,
);
const title = computed(() =>
  editing.value
    ? props.resource === 'rates'
      ? 'Corregir tasa'
      : 'Editar registro'
    : catalog.value.createLabel,
);
const stockDestination = computed(() => {
  const item = detail.value;
  if (!item || !productCatalog.value || !session.can('inventory.read')) return undefined;
  const query =
    props.resource === 'models'
      ? { modelId: item.id }
      : props.resource === 'brands'
        ? { brandId: item.id }
        : { q: textField(item, 'sku') };
  return { name: 'inventory', query };
});

function productBrand(row: ResourceRow) {
  const product = props.resource === 'variants' ? nestedRow(row, 'model') : row;
  return textField(nestedRow(product, 'brand'), 'name');
}

function load(nextPage = page.value) {
  return list.load(
    {
      q: searchApplied.value,
      status: status.value,
      ...(currency.value ? { currencyCode: currency.value } : {}),
    },
    nextPage,
  );
}

function submitSearch() {
  searchApplied.value = search.value.trim();
  void load(1);
}

function clearFilters() {
  search.value = '';
  status.value = 'all';
  currency.value = '';
  submitSearch();
}

function statusLabel(active: boolean) {
  if (active) return props.resource === 'rates' ? 'Disponible' : 'Activo';
  return props.resource === 'users' ? 'Inactivo' : 'Archivado';
}

function openEditor(row: ResourceRow | null) {
  editingPassword.value = false;
  editing.value = row;
  draft.value = initialForm(fields.value, row);
  formErrors.value = {};
  saveError.value = '';
  editorVisible.value = true;
}

async function showPasswordEditor(visible: boolean) {
  editingPassword.value = visible;
  await nextTick();
  document
    .getElementById(visible ? 'editor-password-currentPassword' : 'record-change-password')
    ?.focus();
}

function openDetail(row: ResourceRow) {
  detail.value = row;
  detailVisible.value = true;
}

function allowUpdate(row: ResourceRow) {
  return mayUpdate.value && (props.resource !== 'rates' || row.active);
}

function allowStatus(row: ResourceRow) {
  return (
    mayArchive.value &&
    !(props.resource === 'rates' && !row.active) &&
    !(props.resource === 'users' && row.id === session.user?.id)
  );
}

async function submit() {
  if (saving.value) return;
  formErrors.value = {};
  saveError.value = '';
  const schema = editing.value
    ? (catalog.value.editSchema ?? catalog.value.schema)
    : catalog.value.schema;
  const parsed = schema.safeParse(formPayload(fields.value, draft.value));
  if (!parsed.success) {
    formErrors.value = fieldIssueMessages(parsed.error.issues);
    saveError.value = parsed.error.issues.find((issue) => !issue.path.length)?.message ?? '';
    return;
  }

  saving.value = true;
  try {
    await saveRecord(props.resource, editing.value?.id ?? null, parsed.data);
    if (props.resource === 'accounts') balancesRevision.value++;
    editorVisible.value = false;
    toast.add({ severity: 'success', summary: 'Registro guardado', life: 3500 });
    await load(editing.value ? page.value : 1);
  } catch (failure) {
    saveError.value = failure instanceof ApiRequestError ? failure.message : 'No se pudo guardar.';
  } finally {
    saving.value = false;
  }
}

async function changeStatus(row: ResourceRow) {
  changingStatus.value = row.id;
  try {
    await recordStatus(props.resource, row.id, !row.active);
    if (props.resource === 'accounts') balancesRevision.value++;
    toast.add({
      severity: 'success',
      summary: row.active ? 'Registro archivado' : 'Registro reactivado',
      life: 3500,
    });
    await load();
  } catch (failure) {
    toast.add({
      severity: 'error',
      summary:
        failure instanceof ApiRequestError ? failure.message : 'No se pudo cambiar el estado.',
      life: 6000,
    });
  } finally {
    changingStatus.value = undefined;
  }
}

function confirmStatus(row: ResourceRow) {
  const action = row.active ? 'Archivar' : 'Reactivar';
  confirm.require({
    header: action + ' registro',
    message: row.active
      ? 'El registro seguirá disponible en el historial.'
      : 'El registro volverá a aparecer entre los activos.',
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: action, severity: row.active ? 'danger' : 'primary' },
    rejectProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
    accept: () => void changeStatus(row),
  });
}

onMounted(() => {
  void load();
  if (props.resource === 'variants' && route.query.nuevo === '1' && mayCreate.value)
    openEditor(null);
});
</script>

<template>
  <AppShell>
    <header class="module-heading">
      <div>
        <PageHeading :title="catalog.title" />
        <p v-if="resource === 'users'">Administra las cuentas y consulta su estado de acceso.</p>
        <p v-if="resource === 'rates'">1 USD = X unidades de la moneda seleccionada.</p>
        <p v-if="resource === 'variants'">Variantes, códigos y precios de venta por talla.</p>
        <p v-if="resource === 'models'">Modelos de calzado y sus marcas.</p>
      </div>
      <Button
        v-if="mayCreate"
        :label="catalog.createLabel"
        icon="pi pi-plus"
        @click="openEditor(null)"
      />
    </header>
    <SectionLinks :class="{ 'inventory-tabs': productCatalog }" />

    <FinanceAccountBalances
      v-if="resource === 'accounts' && session.can('finance.read')"
      :key="balancesRevision"
    />

    <section class="records-panel" :aria-label="catalog.title">
      <form class="records-toolbar table-toolbar" role="search" @submit.prevent="submitSearch">
        <div class="records-search">
          <TableSearch
            v-model="search"
            :aria-label="catalog.searchLabel"
            :placeholder="catalog.searchLabel"
            maxlength="120"
          />
          <Button label="Buscar" type="submit" severity="secondary" outlined />
        </div>
        <Select
          v-model="status"
          :options="statuses"
          option-label="label"
          option-value="value"
          aria-label="Filtrar por estado"
          @update:model-value="load(1)"
        />
        <Select
          v-if="moneyFilter"
          v-model="currency"
          :options="currencies"
          option-label="label"
          option-value="value"
          aria-label="Filtrar por moneda"
          @update:model-value="load(1)"
        />
        <Button label="Limpiar" type="button" severity="secondary" text @click="clearFilters" />
      </form>

      <ErpDataTable
        empty-title="Sin registros"
        :error="error"
        @retry="load()"
        :value="items"
        :loading="loading"
        :total-records="total"
        :rows="limit"
        :first="(page - 1) * limit"
        :paginator="total > 0"
        :table-style="{
          minWidth: tableColumns.length > 4 ? '47rem' : productCatalog ? '27rem' : '35rem',
        }"
        data-key="id"
        scrollable
        :pt="{
          tableContainer: {
            tabindex: 0,
            role: 'region',
            'aria-label': `Registros de ${catalog.title.toLowerCase()}`,
          },
        }"
        lazy
        @page="load($event.page + 1)"
      >
        <Column
          v-for="column in tableColumns"
          :key="column.label"
          :header="column.label"
          :header-class="column.numeric ? 'table-number' : undefined"
          :body-class="column.numeric ? 'table-number' : undefined"
        >
          <template #body="{ data }">
            <div v-if="column.key === 'displayName'" class="table-user-name">
              <Avatar :label="initialsFor(column.value(data))" shape="circle" aria-hidden="true" />
              <span class="record-cell">{{ column.value(data) }}</span>
            </div>
            <div
              v-else-if="
                (resource === 'variants' && column.key === 'model') ||
                (resource === 'models' && column.key === 'name')
              "
              class="product-cell"
            >
              <strong>{{ column.value(data) }}</strong>
              <small>{{ productBrand(data) }}</small>
            </div>
            <div v-else-if="resource === 'variants' && column.key === 'sku'" class="product-cell">
              <span class="inventory-product-code">{{ data.sku }}</span>
              <small v-if="data.color">{{ data.color }}</small>
            </div>
            <span v-else-if="resource === 'variants' && column.key === 'salePriceUsd'">
              {{ formatMoney(data.salePriceUsd, 'USD') }}
            </span>
            <span
              v-else
              class="record-cell"
              :class="{
                'table-user-handle': column.key === 'username',
                'table-user-email': column.key === 'email',
                'table-role': column.key === 'role',
              }"
            >
              {{ column.value(data) }}
            </span>
          </template>
        </Column>
        <Column header="Estado">
          <template #body="{ data }">
            <Tag
              class="table-status"
              :severity="data.active ? 'success' : 'secondary'"
              :value="statusLabel(data.active)"
            />
          </template>
        </Column>
        <Column header="Acciones" header-class="table-actions-column">
          <template #body="{ data }">
            <div class="record-actions">
              <TableAction icon="pi-eye" label="Ver" @click="openDetail(data)" />
              <TableAction
                v-if="allowUpdate(data)"
                icon="pi-pencil"
                :label="resource === 'rates' ? 'Corregir' : 'Editar'"
                @click="openEditor(data)"
              />
              <TableAction
                v-if="allowStatus(data)"
                :icon="data.active ? 'pi-box' : 'pi-refresh'"
                :label="data.active ? 'Archivar' : 'Reactivar'"
                :loading="changingStatus === data.id"
                :disabled="Boolean(changingStatus)"
                @click="confirmStatus(data)"
              />
            </div>
          </template>
        </Column>
      </ErpDataTable>
    </section>

    <Dialog
      v-model:visible="editorVisible"
      :header="editingPassword ? 'Cambiar mi contraseña' : title"
      modal
      :draggable="false"
      :closable="!saving"
      :close-on-escape="!saving"
      class="record-dialog"
      @hide="draft = {}"
    >
      <p v-if="resource === 'rates' && editing" class="revision-note">
        {{ textField(editing, 'currencyCode') }}. Al guardar, se creará una versión nueva y se
        archivará la anterior.
      </p>
      <ChangePasswordForm
        v-if="editingPassword"
        v-model:busy="saving"
        prefix="editor-password"
        external-actions
      />
      <form id="edit-record-form" v-else novalidate class="record-form" @submit.prevent="submit">
        <RecordFields
          v-model="draft"
          :fields="fields"
          :errors="formErrors"
          :disabled="saving"
          prefix="edit-record"
        />
        <Message v-if="saveError" severity="error">{{ saveError }}</Message>
      </form>
      <template #footer>
        <template v-if="editingPassword">
          <Button
            label="Volver a editar"
            type="button"
            severity="secondary"
            outlined
            :disabled="saving"
            @click="showPasswordEditor(false)"
          />
          <Button
            type="submit"
            form="editor-password-form"
            label="Cambiar contraseña"
            :loading="saving"
            :disabled="saving"
          />
        </template>
        <template v-else>
          <Button
            v-if="editingOwnAccount"
            id="record-change-password"
            label="Cambiar mi contraseña"
            type="button"
            icon="pi pi-key"
            class="me-auto"
            text
            :disabled="saving"
            @click="showPasswordEditor(true)"
          />
          <Button
            type="button"
            label="Cancelar"
            severity="secondary"
            outlined
            :disabled="saving"
            @click="editorVisible = false"
          />
          <Button
            type="submit"
            form="edit-record-form"
            label="Guardar"
            :loading="saving"
            :disabled="saving"
          />
        </template>
      </template>
    </Dialog>

    <Dialog
      v-model:visible="detailVisible"
      header="Detalle del registro"
      modal
      :draggable="false"
      class="record-dialog"
    >
      <dl v-if="detail" class="record-detail">
        <div v-for="column in catalog.columns" :key="column.label">
          <dt>{{ column.label }}</dt>
          <dd>{{ column.value(detail) || '—' }}</dd>
        </div>
        <div>
          <dt>Estado</dt>
          <dd>{{ statusLabel(detail.active) }}</dd>
        </div>
        <div v-if="resource === 'customers' || resource === 'suppliers'">
          <dt>Dirección</dt>
          <dd>{{ textField(detail, 'address') || '—' }}</dd>
        </div>
        <div v-if="resource === 'customers' || resource === 'suppliers'">
          <dt>Notas</dt>
          <dd>{{ textField(detail, 'notes') || '—' }}</dd>
        </div>
        <div v-if="resource === 'variants'">
          <dt>Umbral de stock bajo</dt>
          <dd>{{ detail.lowStockThreshold ?? 'Valor de la tienda' }}</dd>
        </div>
        <div v-if="resource === 'rates' && detail.replacesId">
          <dt>Versión anterior</dt>
          <dd>{{ detail.replacesId }}</dd>
        </div>
        <div v-if="resource === 'rates' && detail.archivedAt">
          <dt>Archivada</dt>
          <dd>{{ timeLabel(textField(detail, 'archivedAt')) }}</dd>
        </div>
      </dl>
      <template v-if="stockDestination" #footer>
        <RouterLink :to="stockDestination" class="p-button p-component p-button-outlined">
          <i class="pi pi-box" aria-hidden="true" /> Ver existencias
        </RouterLink>
      </template>
    </Dialog>
  </AppShell>
</template>
