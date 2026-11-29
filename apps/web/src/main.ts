import '@fontsource-variable/inter';
import 'primeicons/primeicons.css';
import './styles.css';
import './master-data/styles.css';
import './purchasing/styles.css';
import './sales/styles.css';
import './after-sale/styles.css';
import './finance/styles.css';
import './analytics/styles.css';
import './components/tables.css';
import './components/forms.css';
import Aura from '@primeuix/themes/aura';
import { definePreset } from '@primeuix/themes';
import { createPinia } from 'pinia';
import PrimeVue from 'primevue/config';
import ConfirmationService from 'primevue/confirmationservice';
import ToastService from 'primevue/toastservice';
import { createApp } from 'vue';
import { onSessionExpired } from './api';
import App from './App.vue';
import { createAppRouter } from './router';
import { useSessionStore } from './stores/session';

const preset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#f2f6f9',
      100: '#e9f0f5',
      200: '#d6e2e9',
      300: '#b9cbd8',
      400: '#96adbf',
      500: '#7494ac',
      600: '#557991',
      700: '#45647d',
      800: '#385469',
      900: '#29465c',
      950: '#1b3041',
    },
    colorScheme: {
      light: {
        primary: {
          color: '{primary.700}',
          hoverColor: '{primary.800}',
          activeColor: '{primary.900}',
        },
      },
    },
  },
});

const pinia = createPinia();
const router = createAppRouter(pinia);
onSessionExpired(() => {
  useSessionStore(pinia).clearSession();
  void router.replace({ name: 'login' });
});
createApp(App)
  .use(pinia)
  .use(router)
  .use(ToastService)
  .use(ConfirmationService)
  .use(PrimeVue, {
    theme: {
      preset,
      options: {
        darkModeSelector: false,
        cssLayer: { name: 'primevue', order: 'theme, base, primevue, components, utilities' },
      },
    },
    locale: {
      aria: {
        close: 'Cerrar',
        showPassword: 'Mostrar contraseña',
        hidePassword: 'Ocultar contraseña',
        firstPageLabel: 'Primera página',
        lastPageLabel: 'Última página',
        nextPageLabel: 'Página siguiente',
        prevPageLabel: 'Página anterior',
        pageLabel: 'Página {page}',
        rowsPerPageLabel: 'Registros por página',
      },
    },
  })
  .mount('#app');
