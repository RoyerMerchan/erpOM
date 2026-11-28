<script setup lang="ts">
import Button from 'primevue/button';

withDefaults(
  defineProps<{
    label: string;
    busyLabel?: string;
    icon?: string;
    type?: 'button' | 'submit' | 'reset';
    busy?: boolean;
    disabled?: boolean;
  }>(),
  { type: 'button' },
);
</script>

<template>
  <Button
    :type="type"
    :label="busy && busyLabel ? busyLabel : label"
    :icon="icon ? 'pi ' + icon : undefined"
    icon-pos="right"
    loading-icon="pi pi-spinner pi-spin"
    :loading="busy"
    :disabled="busy || disabled"
    class="access-button"
  />
</template>

<style scoped>
.access-button.p-button {
  position: relative;
  justify-content: center;
  width: 100%;
  min-height: 3.5rem;
  padding: 0.625rem 2.75rem;
  border: 1px solid transparent;
  border-radius: 0.75rem;
  background: var(--access-primary, ButtonFace);
  color: var(--access-primary-text, ButtonText);
  font-size: 0.9375rem;
  font-weight: 650;
  line-height: 1.25;
  text-align: center;
  transition:
    background-color 180ms ease,
    transform 180ms ease;
}

.access-button :deep(.p-button-icon) {
  position: absolute;
  inset-inline-end: 1rem;
  font-size: 1.25rem;
}

.access-button.p-button:not(:disabled):hover {
  background: var(--access-primary-hover, ButtonFace);
}

.access-button.p-button:not(:disabled):active {
  transform: translateY(1px);
}

.access-button.p-button:focus-visible {
  outline: 2px solid var(--access-accent, Highlight);
  outline-offset: 3px;
}

.access-button.p-button:disabled {
  opacity: 1;
  border-color: var(--access-border, ButtonBorder);
  background: var(--access-primary-disabled, ButtonFace);
  color: var(--access-text, GrayText);
  cursor: not-allowed;
}

@media (prefers-reduced-motion: reduce) {
  .access-button.p-button {
    transition: none;
  }

  .access-button :deep(.pi-spin) {
    animation: none;
  }

  .access-button.p-button:not(:disabled):active {
    transform: none;
  }
}
</style>
