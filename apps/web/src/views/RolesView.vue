<script setup lang="ts">
import { roleRecord } from '@max-sport/shared';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Column from 'primevue/column';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import { onMounted, ref } from 'vue';
import type { z } from 'zod';
import { ApiRequestError } from '../api';
import AppShell from '../components/AppShell.vue';
import ErpDataTable from '../components/ErpDataTable.vue';
import PageHeading from '../components/PageHeading.vue';
import SectionLinks from '../components/SectionLinks.vue';
import { getRoles, putFinancialPermissions } from '../master-data/service';
import { useSessionStore } from '../stores/session';

type Role = z.output<typeof roleRecord>;
const session = useSessionStore();
const toast = useToast();
const confirm = useConfirm();
const roles = ref<Role[]>([]);
const initial = ref<Record<string, Pick<Role, 'costs' | 'profits'>>>({});
const loading = ref(true);
const error = ref('');
const saving = ref('');

async function load() {
  loading.value = true;
  error.value = '';
  try {
    roles.value = await getRoles();
    initial.value = Object.fromEntries(
      roles.value.map(({ code, costs, profits }) => [code, { costs, profits }]),
    );
  } catch (failure) {
    error.value =
      failure instanceof ApiRequestError ? failure.message : 'No se pudieron cargar los roles.';
  } finally {
    loading.value = false;
  }
}

function canSave(role: Role) {
  const previous = initial.value[role.code];
  return previous && (role.costs !== previous.costs || role.profits !== previous.profits);
}

async function save(role: Role) {
  saving.value = role.code;
  try {
    const updated = await putFinancialPermissions(role.code, {
      costs: role.costs,
      profits: role.profits,
    });
    initial.value[role.code] = { costs: updated.costs, profits: updated.profits };
    toast.add({ severity: 'success', summary: 'Acceso actualizado', life: 3500 });
  } catch (failure) {
    toast.add({
      severity: 'error',
      summary:
        failure instanceof ApiRequestError ? failure.message : 'No se pudo actualizar el acceso.',
      life: 6000,
    });
  } finally {
    saving.value = '';
  }
}

function confirmSave(role: Role) {
  confirm.require({
    header: 'Actualizar acceso',
    message: 'Los permisos se aplicarán a todas las cuentas del rol ' + role.label + '.',
    acceptProps: { label: 'Guardar' },
    rejectProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
    accept: () => void save(role),
  });
}

onMounted(load);
</script>

<template>
  <AppShell>
    <header class="module-heading">
      <div>
        <PageHeading title="Roles y permisos" />
        <p>Configura quién puede consultar costos y utilidad.</p>
      </div>
    </header>
    <SectionLinks />
    <section class="records-panel" aria-label="Acceso financiero por rol">
      <ErpDataTable
        :value="roles"
        :loading="loading"
        :error="error"
        empty-title="Sin roles disponibles"
        empty-description="No se encontraron roles habilitados para esta vista."
        data-key="code"
        scrollable
        :pt="{ tableContainer: { tabindex: 0, role: 'region', 'aria-label': 'Permisos por rol' } }"
        @retry="load"
      >
        <Column header="Rol">
          <template #body="{ data }">
            <span class="table-role">{{ data.label }}</span>
          </template>
        </Column>
        <Column header="Costos">
          <template #body="{ data }">
            <Checkbox
              v-model="data.costs"
              :input-id="data.code + '-costs'"
              :disabled="
                data.code === 'ADMIN' || !!saving || !session.can('roles.financial.update')
              "
              binary
            />
            <label class="sr-only" :for="data.code + '-costs'">Costos de {{ data.label }}</label>
          </template>
        </Column>
        <Column header="Utilidad">
          <template #body="{ data }">
            <Checkbox
              v-model="data.profits"
              :input-id="data.code + '-profits'"
              :disabled="
                data.code === 'ADMIN' || !!saving || !session.can('roles.financial.update')
              "
              binary
            />
            <label class="sr-only" :for="data.code + '-profits'"
              >Utilidad de {{ data.label }}</label
            >
          </template>
        </Column>
        <Column
          v-if="session.can('roles.financial.update')"
          header="Acciones"
          header-class="table-actions-column"
        >
          <template #body="{ data }">
            <Button
              v-if="data.code !== 'ADMIN'"
              outlined
              size="small"
              label="Guardar"
              :aria-label="'Guardar permisos de ' + data.label"
              :disabled="!canSave(data) || !!saving"
              :loading="saving === data.code"
              @click="confirmSave(data)"
            />
          </template>
        </Column>
      </ErpDataTable>
    </section>
  </AppShell>
</template>
