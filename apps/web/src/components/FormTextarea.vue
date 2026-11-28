<script setup lang="ts">
import Textarea from 'primevue/textarea';
import { computed, useId } from 'vue';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ maxlength?: number | string }>();
const value = defineModel<string>();
const countId = useId();
const limit = computed(() => {
  const max = Number(props.maxlength);
  return Number.isInteger(max) && max > 0 ? max : undefined;
});
</script>

<template>
  <div class="form-textarea">
    <Textarea
      v-bind="$attrs"
      v-model="value"
      :maxlength="limit"
      :aria-describedby="
        [$attrs['aria-describedby'], limit ? countId : undefined].filter(Boolean).join(' ') ||
        undefined
      "
      fluid
    />
    <small v-if="limit" :id="countId" class="form-character-count">
      {{ value?.length ?? 0 }} de {{ limit }} caracteres
    </small>
  </div>
</template>
