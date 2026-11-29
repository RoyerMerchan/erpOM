import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { login, staff } from './support';

test('el superusuario puede cambiar su contraseña y restablecer la de otra cuenta', async ({
  page,
}, testInfo) => {
  const operator = await staff('SUPERUSER');
  const seller = await staff('SELLER');
  const replacement = 'qa-' + randomUUID();
  await login(page, operator);
  await page.goto('/usuarios');

  const search = page.getByRole('textbox', { name: 'Buscar por nombre, usuario, correo o rol' });
  const tabs = page.getByRole('navigation', { name: 'Secciones del módulo' });
  await tabs.getByRole('link', { name: 'Roles y permisos' }).click();
  await expect(page.getByRole('region', { name: 'Permisos por rol' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Costos de Administrador' })).toBeDisabled();
  await tabs.getByRole('link', { name: 'Usuarios', exact: true }).click();
  await search.fill(seller.username);
  await search.press('Enter');
  await expect(
    page.getByText('1 registro · Página 1 de 1 · 25 por página', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Página siguiente' })).toBeDisabled();
  const noMatch = 'sin-coincidencias-' + operator.key;
  let releaseRequest!: () => void;
  const responseGate = new Promise<void>((resolve) => (releaseRequest = resolve));
  await page.route(
    (url) => url.pathname === '/api/v1/users' && url.searchParams.get('q') === noMatch,
    async (route) => {
      await responseGate;
      await route.fulfill({
        status: 503,
        json: { error: { code: 'QA_TABLE_ERROR', message: 'Error de prueba del listado.' } },
      });
    },
    { times: 1 },
  );
  try {
    await search.fill(noMatch);
    await search.press('Enter');
    await expect(page.locator('.erp-data-table')).toHaveAttribute('aria-busy', 'true');
  } finally {
    releaseRequest();
  }
  const tableError = page.getByRole('alert').filter({ hasText: 'Listado no disponible' });
  await expect(tableError).toBeVisible();
  await tableError.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Sin registros' })).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar', exact: true }).click();
  await expect(search).toHaveValue('');
  const directoryRow = page
    .getByRole('row')
    .filter({ has: page.getByText(seller.username, { exact: true }) });
  await expect(directoryRow.locator('.p-avatar')).toHaveText('OQ');
  await expect(directoryRow.getByText('Activo', { exact: true })).toBeVisible();
  await directoryRow.getByRole('button', { name: 'Ver', exact: true }).hover();
  await expect(page.getByRole('tooltip')).toHaveText('Ver');
  await page.mouse.move(0, 0);
  await page.screenshot({ path: testInfo.outputPath('usuarios-escritorio.png'), fullPage: true });
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: 360, height: 800 });
  expect(
    await page.locator('html').evaluate((root) => root.scrollWidth - root.clientWidth),
  ).toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath('usuarios-movil.png'), fullPage: true });
  await page.setViewportSize(viewport);

  const editor = page.getByRole('dialog', { name: 'Editar registro' });
  const editUser = async (username: string) => {
    await search.fill(username);
    await search.press('Enter');
    const row = page.getByRole('row').filter({ has: page.getByText(username, { exact: true }) });
    await row.getByRole('button', { name: 'Editar', exact: true }).click();
    return row;
  };

  const sellerRow = await editUser(seller.username);
  await expect(editor.getByRole('button', { name: 'Cambiar mi contraseña' })).toHaveCount(0);
  const displayName = editor.getByLabel('Nombre', { exact: true });
  await expect(displayName).toHaveCSS('height', '42px');
  await expect(displayName).toHaveAttribute('aria-required', 'true');
  const originalName = await displayName.inputValue();
  await displayName.clear();
  await editor.getByRole('button', { name: 'Guardar' }).click();
  await expect(displayName).toBeFocused();
  await expect(displayName).toHaveAttribute('aria-invalid', 'true');
  await expect(displayName).toHaveAccessibleDescription(/.+/);
  await page.screenshot({ path: testInfo.outputPath('formulario-usuarios.png') });
  await editor.getByRole('button', { name: 'Cancelar' }).click();
  await expect(editor).toBeHidden();
  await editUser(seller.username);
  await expect(displayName).toHaveValue(originalName);
  const temporary = editor.getByLabel('Nueva contraseña temporal');
  await expect(temporary).toHaveValue('');
  await expect(temporary).toHaveAccessibleDescription(/Al menos 8 caracteres/);
  await temporary.fill(randomUUID().slice(0, 8));
  const save = editor.getByRole('button', { name: 'Guardar' });
  let saveRequests = 0;
  let resumeSave!: () => void;
  const saveGate = new Promise<void>((resolve) => (resumeSave = resolve));
  await page.route(
    (url) => url.pathname === '/api/v1/users/' + seller.id,
    async (route) => {
      if (route.request().method() === 'PUT') {
        saveRequests++;
        await saveGate;
      }
      await route.continue();
    },
  );
  try {
    await save.click();
    await expect.poll(() => saveRequests).toBe(1);
    await expect(save).toBeDisabled();
    await expect(editor.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    await editor.locator('form').evaluate((form: HTMLFormElement) => form.requestSubmit());
    await page.keyboard.press('Escape');
    await expect(editor).toBeVisible();
  } finally {
    resumeSave();
  }
  await expect(sellerRow).toContainText('Cambio de contraseña pendiente', { timeout: 12_000 });
  expect(saveRequests).toBe(1);

  await editUser(operator.username);
  await expect(editor.getByLabel('Nueva contraseña temporal')).toHaveCount(0);
  const change = editor.getByRole('button', { name: 'Cambiar mi contraseña' });
  await change.click();
  const passwordEditor = page.getByRole('dialog', { name: 'Cambiar mi contraseña' });
  const current = passwordEditor.getByLabel('Contraseña actual', { exact: true });
  await expect(current).toBeFocused();
  await current.fill(operator.password);
  await passwordEditor.getByRole('button', { name: 'Volver a editar' }).click();
  await expect(change).toBeFocused();
  await change.press('Enter');
  await expect(current).toHaveValue('');
  await current.fill(operator.password);
  await passwordEditor.getByLabel('Contraseña nueva', { exact: true }).fill(replacement);
  const confirmation = passwordEditor.getByLabel('Repetir contraseña nueva', { exact: true });
  await confirmation.fill('confirmacion-distinta');
  const submit = passwordEditor.getByRole('button', { name: 'Cambiar contraseña', exact: true });
  await submit.click();
  await expect(passwordEditor.getByText('Las contraseñas no coinciden.')).toBeVisible();
  await expect(confirmation).toHaveAccessibleDescription('Las contraseñas no coinciden.');
  await confirmation.fill(replacement);
  await submit.click();
  await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
  await login(page, { ...operator, password: replacement });
});
