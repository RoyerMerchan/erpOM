<script setup lang="ts">
defineProps<{ required?: boolean }>();
</script>

<template>
  <label class="form-label" :data-required="required || undefined">
    <slot />
  </label>
</template>
