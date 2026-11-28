import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useWorkspaceStore = defineStore('workspace', () => {
  const sidebarCollapsed = ref(false);
  return { sidebarCollapsed };
});
