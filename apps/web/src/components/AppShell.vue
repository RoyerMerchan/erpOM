<script setup lang="ts">
import Avatar from 'primevue/avatar';
import Drawer from 'primevue/drawer';
import Menu from 'primevue/menu';
import Message from 'primevue/message';
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ApiRequestError } from '../api';
import { firstAccessibleSection, menuGroups, sections } from '../navigation';
import { useSessionStore } from '../stores/session';
import { useWorkspaceStore } from '../stores/workspace';
import AppNavigation from './AppNavigation.vue';
import BrandLockup from './BrandLockup.vue';
import { initialsFor } from './identity';
import './workspace.css';

const session = useSessionStore();
const workspace = useWorkspaceStore();
const route = useRoute();
const router = useRouter();
const mobile = window.matchMedia('(max-width: 900px)');
const mobileToggle = useTemplateRef<HTMLButtonElement>('mobile-toggle');
const profileMenu = useTemplateRef<InstanceType<typeof Menu>>('profile-menu');
const drawerOpen = ref(false);
const profileOpen = ref(false);
const signingOut = ref(false);
const signOutError = ref('');
const activeModule = computed(() =>
  menuGroups.flatMap(({ items }) => items).find(({ area }) => area === route.meta.area),
);
const activeSection = computed(() => sections.find(({ path }) => path === route.path));
const currentSection = computed(() => {
  if (route.meta.sectionLabel) return route.meta.sectionLabel;
  if (activeSection.value) return activeSection.value.label;
  if (route.name === 'access-denied') return 'Acceso restringido';
  if (route.name === 'account') return 'Mi cuenta';
  return activeModule.value?.label ?? 'Resumen';
});
const parentSection = computed(() => {
  const module = activeModule.value;
  if (!module || module.label === currentSection.value) return;
  const path = firstAccessibleSection(module.area, session.can)?.path;
  return { label: module.label, path: path === route.path ? undefined : path };
});
const initials = computed(() => initialsFor(session.user?.displayName));
const profileItems = computed(() => [
  {
    label: 'Mi cuenta',
    icon: 'pi pi-user',
    command: () => router.push({ name: 'account' }),
  },
  {
    label: 'Cerrar sesión',
    icon: 'pi pi-sign-out',
    disabled: signingOut.value,
    command: signOut,
  },
]);

function closeDrawerAtDesktop(event: MediaQueryListEvent) {
  if (!event.matches) drawerOpen.value = false;
}

function restoreDrawerFocus() {
  if (mobile.matches) mobileToggle.value?.focus();
}

onMounted(() => mobile.addEventListener('change', closeDrawerAtDesktop));
onUnmounted(() => mobile.removeEventListener('change', closeDrawerAtDesktop));

async function signOut() {
  if (signingOut.value) return;
  signingOut.value = true;
  signOutError.value = '';
  try {
    await session.signOut();
    drawerOpen.value = false;
    await router.replace({ name: 'login' });
  } catch (error) {
    drawerOpen.value = false;
    signOutError.value =
      error instanceof ApiRequestError ? error.message : 'No se pudo cerrar la sesión.';
  } finally {
    signingOut.value = false;
  }
}
</script>

<template>
  <div class="workspace-shell" :class="{ 'workspace-collapsed': workspace.sidebarCollapsed }">
    <a class="skip-link" href="#workspace-content">Ir al contenido</a>

    <aside id="workspace-sidebar" class="workspace-sidebar">
      <BrandLockup :name="session.shop?.name" :logo-url="session.shop?.logoUrl" />
      <AppNavigation
        :collapsed="workspace.sidebarCollapsed"
        :signing-out="signingOut"
        @sign-out="signOut"
      />
    </aside>

    <div class="workspace-body">
      <header class="workspace-topbar">
        <div class="workspace-location">
          <button
            type="button"
            class="workspace-toggle desktop-menu-toggle"
            :aria-label="
              workspace.sidebarCollapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'
            "
            aria-controls="workspace-sidebar"
            :aria-expanded="!workspace.sidebarCollapsed"
            @click="workspace.sidebarCollapsed = !workspace.sidebarCollapsed"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.65"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="4.5" width="18" height="15" rx="2" />
              <path d="M9 4.5v15" />
              <path :d="workspace.sidebarCollapsed ? 'm13 9 3 3-3 3' : 'm16 9-3 3 3 3'" />
            </svg>
          </button>
          <button
            ref="mobile-toggle"
            type="button"
            aria-label="Abrir menú"
            aria-haspopup="dialog"
            :aria-expanded="drawerOpen"
            class="workspace-toggle mobile-menu-toggle"
            @click="drawerOpen = true"
          >
            <span class="pi pi-bars" aria-hidden="true" />
          </button>
          <nav class="workspace-breadcrumbs" aria-label="Ubicación">
            <ol>
              <li v-if="parentSection" class="workspace-parent">
                <RouterLink v-if="parentSection.path" :to="parentSection.path">
                  {{ parentSection.label }}
                </RouterLink>
                <span v-else>{{ parentSection.label }}</span>
                <span class="pi pi-angle-right" aria-hidden="true" />
              </li>
              <li class="workspace-section" aria-current="page" :title="currentSection">
                {{ currentSection }}
              </li>
            </ol>
          </nav>
        </div>
        <template v-if="session.user">
          <button
            type="button"
            class="workspace-profile"
            :aria-label="'Perfil de ' + session.user.displayName"
            aria-haspopup="menu"
            :aria-controls="profileOpen ? 'workspace-profile-menu_list' : undefined"
            :aria-expanded="profileOpen"
            @click="profileMenu?.toggle($event)"
          >
            <Avatar :label="initials" shape="circle" class="profile-avatar" aria-hidden="true" />
            <span class="profile-copy">
              <strong>{{ session.user.displayName }}</strong>
              <span>{{ session.user.role.label }}</span>
            </span>
            <span class="pi pi-angle-down profile-chevron" aria-hidden="true" />
          </button>
          <Menu
            id="workspace-profile-menu"
            ref="profile-menu"
            :model="profileItems"
            aria-label="Menú de perfil"
            class="workspace-profile-menu"
            popup
            @show="profileOpen = true"
            @hide="profileOpen = false"
          >
            <template #start>
              <div class="profile-menu-copy">
                <strong>{{ session.user.displayName }}</strong>
                <span>{{ session.user.role.label }}</span>
              </div>
            </template>
          </Menu>
        </template>
      </header>

      <main id="workspace-content" tabindex="-1" class="workspace-content">
        <Message v-if="signOutError" severity="error" class="mb-6">{{ signOutError }}</Message>
        <slot />
      </main>
    </div>

    <Drawer
      v-model:visible="drawerOpen"
      header="Menú"
      aria-label="Menú"
      class="mobile-nav-drawer"
      block-scroll
      @after-hide="restoreDrawerFocus"
    >
      <template #header>
        <BrandLockup :name="session.shop?.name" :logo-url="session.shop?.logoUrl" />
      </template>
      <AppNavigation :signing-out="signingOut" @navigate="drawerOpen = false" @sign-out="signOut" />
    </Drawer>
  </div>
</template>
