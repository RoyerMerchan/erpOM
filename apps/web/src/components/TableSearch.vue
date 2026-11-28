<script setup lang="ts">
import InputText from 'primevue/inputtext';

defineOptions({ inheritAttrs: false });
const value = defineModel<string>({ required: true });
</script>

<template>
  <span class="table-search-field">
    <i class="pi pi-search" aria-hidden="true" />
    <InputText v-bind="$attrs" v-model="value" fluid />
  </span>
</template>
