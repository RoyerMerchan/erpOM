<script setup lang="ts">
defineProps<{
  id: string;
  label: string;
  icon: string;
  placeholder: string;
  autocomplete: string;
  type?: 'text' | 'password';
  required?: boolean;
  disabled?: boolean;
  error?: string;
}>();
</script>

<template>
  <div class="access-field">
    <label :for="id">{{ label }}</label>
    <div class="access-field-control" :class="{ 'access-field-with-action': $slots.action }">
      <i class="pi access-field-icon" :class="icon" aria-hidden="true"></i>
      <input
        :id="id"
        :name="id"
        :type="type ?? 'text'"
        :placeholder="placeholder"
        :autocomplete="autocomplete"
        autocapitalize="none"
        spellcheck="false"
        :required="required"
        :disabled="disabled"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="error ? id + '-error' : undefined"
      />
      <div v-if="$slots.action" class="access-field-action">
        <slot name="action" />
      </div>
    </div>
    <p :id="id + '-error'" class="access-field-error" :class="{ 'has-error': error }">
      <template v-if="error">
        <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
        <span>{{ error }}</span>
      </template>
    </p>
  </div>
</template>

<style scoped>
.access-field {
  display: grid;
  min-width: 0;
}

.access-field label {
  margin-block-end: 0.5rem;
  color: var(--access-text, CanvasText);
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.25;
}

.access-field-control {
  position: relative;
}

.access-field-icon,
.access-field-action {
  position: absolute;
  inset-block-start: 50%;
  transform: translateY(-50%);
}

.access-field-icon {
  z-index: 1;
  inset-inline-start: 1rem;
  color: var(--access-icon, GrayText);
  font-size: 1.25rem;
  pointer-events: none;
  transition: color 180ms ease;
}

.access-field-control:focus-within .access-field-icon {
  color: var(--access-accent, LinkText);
}

.access-field-action {
  inset-inline-end: 0.4rem;
}

.access-field-control input {
  width: 100%;
  height: 3.5rem;
  padding-inline: 2.875rem 1rem;
  border: 1px solid var(--access-input-border, GrayText);
  border-radius: 0.6875rem;
  background: var(--access-input-surface, Canvas);
  color: var(--access-text, CanvasText);
  font-size: 1rem;
  transition: border-color 180ms ease;
}

.access-field-with-action input {
  padding-inline-end: 3.4rem;
}

.access-field-with-action input::-ms-reveal {
  display: none;
}

.access-field-control input::placeholder {
  color: var(--access-muted, GrayText);
  opacity: 1;
}

.access-field-control input:is(:autofill, :-webkit-autofill) {
  box-shadow: 0 0 0 4rem var(--access-input-surface, Canvas) inset;
  -webkit-text-fill-color: var(--access-text, CanvasText);
  caret-color: var(--access-text, CanvasText);
}

.access-field-control input:not(:disabled, [aria-invalid]):hover {
  border-color: var(--access-icon, CanvasText);
}

.access-field-control input:focus {
  border-color: var(--access-accent, LinkText);
  outline: 2px solid color-mix(in srgb, var(--access-accent, LinkText) 36%, transparent);
  outline-offset: 2px;
}

.access-field-control input[aria-invalid] {
  border-color: var(--access-error, #f87171);
}

.access-field-control input:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.access-field-error {
  display: flex;
  align-items: baseline;
  gap: 0.375rem;
  min-block-size: var(--access-feedback-space, 0px);
  margin: 0;
  color: var(--access-error, #f87171);
  font-size: 0.8125rem;
  line-height: 1.4;
}

.access-field-error.has-error {
  padding-block-start: 0.3rem;
}

@media (forced-colors: active) {
  .access-field-control input:focus-visible {
    outline-color: Highlight;
  }
}

@media (prefers-reduced-motion: reduce) {
  .access-field-icon,
  .access-field-control input {
    transition: none;
  }
}
</style>
