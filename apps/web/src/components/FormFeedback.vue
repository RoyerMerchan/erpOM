<script setup lang="ts">
defineProps<{ id: string; error?: string; hint?: string }>();
</script>

<template>
  <div class="form-feedback">
    <p v-if="error" :id="id" class="field-error" role="alert">
      <i class="pi pi-exclamation-circle" aria-hidden="true" />
      {{ error }}
    </p>
    <p v-else-if="hint" :id="id" class="record-hint">{{ hint }}</p>
  </div>
</template>
