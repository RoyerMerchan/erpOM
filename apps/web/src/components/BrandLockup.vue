<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { omStoreLogoUrl } from '../brand';

const props = defineProps<{ name?: string; logoUrl?: string | null }>();
const shopName = computed(() => {
  const name = props.name?.trim();
  return name && name !== 'MAX Sport Manager' && name !== 'OM ERP' ? name : '';
});
const unavailable = ref(false);
watch(
  () => props.logoUrl,
  () => {
    unavailable.value = false;
  },
);
</script>

<template>
  <div class="brand-lockup">
    <img
      v-if="logoUrl && !unavailable"
      :src="logoUrl"
      class="brand-emblem brand-emblem-custom"
      alt=""
      referrerpolicy="no-referrer"
      @error="unavailable = true"
    />
    <span v-else class="brand-emblem om-store-emblem" aria-hidden="true">
      <img :src="omStoreLogoUrl" alt="" width="640" height="640" />
    </span>
    <span class="brand-wordmark">
      <strong>OM ERP</strong>
      <span v-if="shopName" class="brand-shop-name" :title="shopName">{{ shopName }}</span>
    </span>
  </div>
</template>
