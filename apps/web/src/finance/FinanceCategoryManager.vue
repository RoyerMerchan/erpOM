<script setup lang="ts">
import { financeCategoryInput } from '@max-sport/shared';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import TablePagination from '../components/TablePagination.vue';
import { ref, watch } from 'vue';
import TableAction from '../components/TableAction.vue';
import FormFeedback from '../components/FormFeedback.vue';
import FormLabel from '../components/FormLabel.vue';
import { fieldIssueMessages } from '../master-data/field-types';
import TableSearch from '../components/TableSearch.vue';
import TableState from '../components/TableState.vue';
import { usePagedList } from '../master-data/usePagedList';
import { failureMessage } from '../purchasing/form';
import { getFinanceCategories, saveFinanceCategory } from './service';

const open = defineModel<boolean>({ required: true });
type Category = Awaited<ReturnType<typeof getFinanceCategories>>['items'][number];
const { items, page, total, limit, loading, error, load } = usePagedList(getFinanceCategories);
limit.value = 12;
const q = ref('');
const applied = ref('');
const formOpen = ref(false);
const editing = ref<string | null>(null);
const name = ref('');
const active = ref(true);
const saving = ref(false);
const saveError = ref('');
const nameError = ref('');

const loadPage = (next = 1) => load({ status: 'all', q: applied.value }, next);
function search() {
  applied.value = q.value;
  void loadPage();
}
function clearSearch() {
  q.value = '';
  search();
}
function edit(record?: Category) {
  if (saving.value) return;
  editing.value = record?.id ?? null;
  name.value = record?.name ?? '';
  active.value = record?.active ?? true;
  formOpen.value = true;
  saveError.value = '';
  nameError.value = '';
}
async function save() {
  if (saving.value) return;
  saveError.value = '';
  nameError.value = '';
  const input = financeCategoryInput.safeParse({ name: name.value, active: active.value });
  if (!input.success) {
    nameError.value = fieldIssueMessages(input.error.issues).name ?? '';
    if (!nameError.value)
      saveError.value = input.error.issues[0]?.message ?? 'Revisa la categoría.';
    return;
  }
  saving.value = true;
  try {
    await saveFinanceCategory(editing.value, input.data);
    formOpen.value = false;
    await loadPage(page.value);
  } catch (failure) {
    saveError.value = failureMessage(failure, 'No se pudo guardar la categoría.');
  } finally {
    saving.value = false;
  }
}
watch(open, (visible) => {
  if (visible) void loadPage();
  else formOpen.value = false;
});
</script>

<template>
  <Dialog
    v-model:visible="open"
    header="Categorías de gasto"
    modal
    :draggable="false"
    :closable="!saving"
    :close-on-escape="!saving"
    :style="{ width: 'min(92vw, 36rem)' }"
  >
    <div class="finance-stack">
      <form class="activity-search table-toolbar" role="search" @submit.prevent="search">
        <div class="field">
          <label for="category-q">Buscar por nombre</label>
          <TableSearch
            id="category-q"
            v-model="q"
            maxlength="120"
            placeholder="Nombre de la categoría"
          />
        </div>
        <Button type="submit" label="Buscar" variant="outlined" :loading="loading" />
        <Button type="button" label="Limpiar" severity="secondary" text @click="clearSearch" />
      </form>
      <Button
        type="button"
        label="Crear categoría"
        icon="pi pi-plus"
        variant="outlined"
        size="small"
        class="activity-fit"
        :disabled="saving"
        @click="edit()"
      />
      <form v-if="formOpen" id="finance-category-form" class="finance-stack" @submit.prevent="save">
        <div class="field">
          <FormLabel for="category-name" required>Nombre de la categoría</FormLabel>
          <InputText
            id="category-name"
            v-model="name"
            maxlength="100"
            :invalid="Boolean(nameError)"
            :aria-describedby="nameError ? 'finance-category-name-error' : undefined"
            :disabled="saving"
            required
            fluid
            @invalid.prevent="nameError = 'Ingresa el nombre de la categoría.'"
          />
          <FormFeedback id="finance-category-name-error" :error="nameError" />
        </div>
        <label for="category-active" class="activity-check">
          <Checkbox input-id="category-active" v-model="active" :disabled="saving" binary />
          Disponible para nuevos gastos
        </label>
        <Message v-if="saveError" severity="error">{{ saveError }}</Message>
      </form>
      <TableState
        v-if="error || !items.length"
        :loading
        :error
        empty-title="Sin categorías"
        retry
        @retry="loadPage(page)"
      />
      <ul v-else class="sale-detail-list">
        <li v-for="category in items" :key="category.id">
          <span>{{ category.name }}<template v-if="!category.active"> · Archivada</template></span>
          <TableAction
            icon="pi-pencil"
            :label="'Editar ' + category.name"
            :disabled="saving"
            @click="edit(category)"
          />
        </li>
      </ul>
      <TablePagination
        v-if="total > 0"
        :rows="limit"
        :total-records="total"
        :first="(page - 1) * limit"
        @page="loadPage($event.page + 1)"
      />
    </div>
    <template v-if="formOpen" #footer>
      <Button
        type="button"
        label="Cancelar"
        severity="secondary"
        outlined
        :disabled="saving"
        @click="formOpen = false"
      />
      <Button
        type="submit"
        form="finance-category-form"
        label="Guardar categoría"
        :loading="saving"
        :disabled="saving"
      />
    </template>
  </Dialog>
</template>
