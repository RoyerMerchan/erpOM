<script setup lang="ts">
import { loginSchema } from '@max-sport/shared';
import { nextTick, reactive, ref, useTemplateRef } from 'vue';
import { useRouter } from 'vue-router';
import { ApiRequestError } from '../api';
import { omStoreLogoUrl } from '../brand';
import AccessButton from '../components/AccessButton.vue';
import AccessField from '../components/AccessField.vue';
import { useSessionStore } from '../stores/session';
import './login.css';

const session = useSessionStore();
const router = useRouter();
const loginForm = useTemplateRef<HTMLFormElement>('login-form');
type Credential = 'username' | 'password';
const fieldErrors = reactive<Partial<Record<Credential, string>>>({});
const requestError = ref('');
const submitting = ref(false);
const passwordVisible = ref(false);

function clearError(field: Credential) {
  delete fieldErrors[field];
  requestError.value = '';
}

async function submit() {
  const form = loginForm.value;
  if (!form || submitting.value) return;
  clearError('username');
  clearError('password');
  const parsed = loginSchema.safeParse(Object.fromEntries(new FormData(form)));
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if ((field === 'username' || field === 'password') && !fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    await nextTick();
    form.querySelector<HTMLInputElement>(fieldErrors.username ? '#username' : '#password')?.focus();
    return;
  }

  submitting.value = true;
  try {
    await session.signIn(parsed.data);
    await router.replace({ name: 'dashboard' });
  } catch (error) {
    requestError.value =
      error instanceof ApiRequestError ? error.message : 'No se pudo iniciar sesión.';
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main class="login-shell">
    <div class="login-frame">
      <div class="login-brand">
        <div class="login-logo om-store-emblem">
          <img :src="omStoreLogoUrl" alt="OM Store" width="640" height="640" />
        </div>
        <div class="login-brand-copy">
          <p class="login-statement">Controla tu negocio <span>con claridad</span></p>
          <p class="login-description">
            Gestiona inventario, ventas y operación desde un solo lugar.
          </p>
        </div>
      </div>

      <section class="login-main" aria-labelledby="login-heading">
        <div class="login-form-wrap">
          <header class="login-form-header">
            <div class="login-product">
              <span class="login-product-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
                  <g stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
                    <path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z" />
                    <path
                      d="m3.5 12 8.5 4.5 8.5-4.5m-17 4.5L12 21l8.5-4.5"
                      stroke-linecap="round"
                    />
                  </g>
                </svg>
              </span>
              <span>OM ERP</span>
            </div>
            <h1 id="login-heading">Iniciar sesión</h1>
          </header>

          <span class="sr-only" role="status">{{
            submitting ? 'Verificando credenciales...' : ''
          }}</span>

          <form ref="login-form" class="login-form" novalidate @submit.prevent="submit">
            <AccessField
              id="username"
              label="Usuario"
              icon="pi-id-card"
              placeholder="Ingresa tu usuario"
              autocomplete="username"
              :error="fieldErrors.username"
              required
              @input="clearError('username')"
            />
            <AccessField
              id="password"
              label="Clave de acceso"
              icon="pi-key"
              placeholder="Ingresa tu contraseña"
              autocomplete="current-password"
              :type="passwordVisible ? 'text' : 'password'"
              :error="fieldErrors.password"
              required
              @input="clearError('password')"
            >
              <template #action>
                <button
                  type="button"
                  class="login-mask-toggle"
                  :aria-label="passwordVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                  aria-controls="password"
                  @click="passwordVisible = !passwordVisible"
                >
                  <i
                    class="pi"
                    :class="passwordVisible ? 'pi-eye-slash' : 'pi-eye'"
                    aria-hidden="true"
                  ></i>
                </button>
              </template>
            </AccessField>

            <div class="login-request-error" role="alert">
              <p v-if="requestError || session.restoreError">
                <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
                {{ requestError || session.restoreError }}
              </p>
            </div>

            <AccessButton
              type="submit"
              label="Acceder al sistema"
              busy-label="Verificando credenciales..."
              icon="pi-arrow-right"
              :busy="submitting"
            />
          </form>

          <p class="login-help">
            <span class="login-help-icon" aria-hidden="true">
              <i class="pi pi-headphones"></i>
            </span>
            <span>
              <strong>¿Necesitas ayuda?</strong>
              Contacta al administrador del sistema.
            </span>
          </p>
        </div>
      </section>
    </div>
  </main>
</template>
