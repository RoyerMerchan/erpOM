<script setup lang="ts">
import Button from 'primevue/button';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { firstAccessibleSection, menuGroups } from '../navigation';
import { useSessionStore } from '../stores/session';

const props = defineProps<{ signingOut: boolean; collapsed?: boolean }>();
const emit = defineEmits<{ navigate: []; signOut: [] }>();
const route = useRoute();
const session = useSessionStore();
const tooltip = ref<{ label: string; x: number; y: number }>();
let tooltipTimer: number | undefined;
const groups = computed(() =>
  menuGroups
    .map(({ label, items }) => ({
      label,
      links: items.flatMap((item) => {
        const section = firstAccessibleSection(item.area, session.can);
        return section ? [{ ...item, path: section.path }] : [];
      }),
    }))
    .filter(({ links }) => links.length),
);

function tooltipTarget(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLElement>('[data-nav-label]') : null;
}

function showTooltip(event: PointerEvent | FocusEvent) {
  if (!props.collapsed) return;
  const anchor = tooltipTarget(event.target);
  if (!anchor || !anchor.dataset.navLabel) return;
  if (
    event instanceof PointerEvent
      ? event.pointerType !== 'mouse'
      : !anchor.matches(':focus-visible')
  ) {
    return;
  }
  window.clearTimeout(tooltipTimer);
  const { right, top, height } = anchor.getBoundingClientRect();
  tooltip.value = {
    label: anchor.dataset.navLabel,
    x: right + 10,
    y: Math.max(18, Math.min(top + height / 2, window.innerHeight - 18)),
  };
}

function closeTooltip() {
  window.clearTimeout(tooltipTimer);
  tooltip.value = undefined;
}

function scheduleTooltipClose() {
  window.clearTimeout(tooltipTimer);
  tooltipTimer = window.setTimeout(closeTooltip, 180);
}

function leaveTooltip(event: PointerEvent | FocusEvent) {
  if (tooltipTarget(event.target) === tooltipTarget(event.relatedTarget)) return;
  if (event.type === 'focusout') closeTooltip();
  else scheduleTooltipClose();
}

function keepTooltip() {
  window.clearTimeout(tooltipTimer);
}

function dismissOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') closeTooltip();
}

watch(() => props.collapsed, closeTooltip);
watch(
  () => Boolean(tooltip.value),
  (visible, _previous, onCleanup) => {
    if (!visible) return;
    document.addEventListener('keydown', dismissOnEscape);
    window.addEventListener('resize', closeTooltip);
    onCleanup(() => {
      document.removeEventListener('keydown', dismissOnEscape);
      window.removeEventListener('resize', closeTooltip);
    });
  },
);
onBeforeUnmount(closeTooltip);
</script>

<template>
  <div
    class="navigation-stack"
    :class="{ 'navigation-collapsed': collapsed }"
    @pointerover="showTooltip"
    @pointerout="leaveTooltip"
    @focusin="showTooltip"
    @focusout="leaveTooltip"
  >
    <nav class="app-navigation" aria-label="Navegación principal" @scroll.passive="closeTooltip">
      <div v-for="group in groups" :key="group.label" class="navigation-group">
        <p class="navigation-group-title">{{ group.label }}</p>
        <ul class="navigation-group-links" :aria-label="group.label">
          <li v-for="item in group.links" :key="item.area">
            <RouterLink
              :to="item.path"
              class="navigation-link"
              :class="{ 'navigation-active': route.meta.area === item.area }"
              :data-nav-label="item.label"
              @click="emit('navigate')"
            >
              <span class="pi" :class="item.icon" aria-hidden="true" />
              <span class="navigation-label">{{ item.label }}</span>
            </RouterLink>
          </li>
        </ul>
      </div>
    </nav>
    <div class="navigation-account">
      <RouterLink
        :to="{ name: 'account' }"
        class="navigation-link"
        data-nav-label="Mi cuenta"
        @click="emit('navigate')"
      >
        <span class="pi pi-user" aria-hidden="true" />
        <span class="navigation-label">Mi cuenta</span>
      </RouterLink>
      <Button
        class="navigation-sign-out"
        aria-label="Cerrar sesión"
        data-nav-label="Cerrar sesión"
        text
        :loading="signingOut"
        @click="emit('signOut')"
      >
        <span
          class="pi"
          :class="signingOut ? 'pi-spinner pi-spin' : 'pi-sign-out'"
          aria-hidden="true"
        />
        <span class="navigation-label">Cerrar sesión</span>
      </Button>
    </div>
    <Teleport to="body">
      <span
        v-if="tooltip"
        class="navigation-tooltip"
        role="tooltip"
        :style="{ top: tooltip.y + 'px', left: tooltip.x + 'px' }"
        @pointerenter="keepTooltip"
        @pointerleave="scheduleTooltipClose"
      >
        {{ tooltip.label }}
      </span>
    </Teleport>
  </div>
</template>
