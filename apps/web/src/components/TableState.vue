<script setup lang="ts">
defineProps<{
  loading?: boolean;
  error?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  retry?: boolean;
}>();

const emit = defineEmits<{ retry: [] }>();
</script>

<template>
  <div class="table-state" :role="error ? 'alert' : 'status'">
    <i
      class="pi table-state-icon"
      :class="loading ? 'pi-spinner pi-spin' : error ? 'pi-exclamation-circle' : 'pi-inbox'"
      aria-hidden="true"
    />
    <div>
      <strong>{{
        loading
          ? 'Cargando registros…'
          : error
            ? 'Listado no disponible'
            : (emptyTitle ?? 'Sin registros')
      }}</strong>
      <p v-if="!loading">
        {{ error || emptyDescription || 'No hay registros para los filtros aplicados.' }}
      </p>
      <button v-if="error && retry" class="inline-action" type="button" @click="emit('retry')">
        Reintentar
      </button>
    </div>
  </div>
</template>
