import { expect, test } from '@playwright/test';
import { rateRecord } from '@max-sport/shared';
import { choose, create, createContact, login, staff } from './support';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

test('la navegación y la matriz de tallas caben a 360 px', async ({ page }, testInfo) => {
  const user = await staff('ADMIN');
  await login(page, user);
  const supplier = await createContact(page.request, '/suppliers', 'Proveedor móvil ' + user.key);
  await create(
    page.request,
    '/rates',
    {
      currencyCode: 'COP',
      unitsPerUsd: '4000',
      effectiveAt: new Date(Date.now() - 90_000).toISOString(),
    },
    rateRecord,
  );
  const withoutOverflow = async (route: string) => {
    const overflow = () =>
      page.locator('html').evaluate((html) => html.scrollWidth - html.clientWidth);
    await expect
      .poll(overflow, { message: 'Desbordamiento horizontal en ' + route })
      .toBeLessThanOrEqual(1);
  };

  await expect(page.getByText('Ventas netas', { exact: true }).first()).toBeVisible({
    timeout: 12_000,
  });
  await withoutOverflow('/dashboard');
  await page.screenshot({ path: testInfo.outputPath('inicio-360.png') });
  await page.getByRole('button', { name: 'Abrir menú' }).press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Menú' });
  await expect(drawer).toBeVisible();
  await expect(drawer.locator('.brand-emblem img')).toHaveAttribute(
    'src',
    /\/c3fc4a9b-dec5-473f-8fc9-866f44ff94a2\.jpg$/,
  );
  await expect(
    drawer.getByRole('list', { name: 'Operaciones' }).getByRole('link', { name: 'Apartados' }),
  ).toBeVisible();
  await expect(drawer.getByRole('link', { name: 'Mi cuenta', exact: true })).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Cerrar sesión', exact: true })).toBeVisible();
  await page.mouse.move(300, 300);
  await page.screenshot({ path: testInfo.outputPath('menu-360.png') });
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  const menuButton = page.getByRole('button', { name: 'Abrir menú' });
  await expect(menuButton).toBeFocused();
  const profileButton = page.getByRole('button', { name: /^Perfil de / });
  await profileButton.tap();
  const profile = page.getByRole('menu', { name: 'Menú de perfil' });
  await expect(profile.getByRole('menuitem', { name: 'Mi cuenta' })).toBeVisible();
  await expect(
    page.locator('#workspace-profile-menu').getByText('Administrador', { exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(profileButton).toBeFocused();
  await menuButton.tap();
  await drawer.getByRole('link', { name: 'Reportes', exact: true }).click();
  await expect(drawer).not.toBeVisible();
  await expect(page.getByRole('main')).toHaveCSS('padding-left', '16px');
  await expect(page.getByRole('navigation', { name: 'Ubicación' })).toHaveText('Reportes');
  await expect(page.getByRole('heading', { name: 'Reportes', exact: true })).toBeVisible();
  await expect(page.getByText('Ventas netas', { exact: true }).first()).toBeVisible();
  const tooltip = page.getByRole('tooltip');
  const salesHelp = page.getByRole('button', { name: 'Ayuda sobre el reporte de ventas' });
  await salesHelp.press('Enter');
  await expect(tooltip).toContainText('después de descuentos y devoluciones');
  await expect(salesHelp).toHaveAccessibleDescription(/ventas después de descuentos/);
  await salesHelp.press('Escape');
  await expect(tooltip).toBeHidden();
  await expect(salesHelp).toBeFocused();
  await page.getByRole('button', { name: 'Caja', exact: true }).tap();
  await page.getByRole('button', { name: 'Ayuda sobre el reporte de caja' }).tap();
  await expect(tooltip).toContainText('el dinero que entró y salió');
  const bounds = await tooltip.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(360);
  await page.screenshot({ path: testInfo.outputPath('ayuda-360.png') });
  await page.getByRole('heading', { name: 'Reportes', exact: true }).tap();
  await expect(tooltip).toBeHidden();
  await page.getByRole('button', { name: 'Ventas', exact: true }).tap();
  const cards = page.locator('.analytics-report-cards');
  await expect(cards.locator('dt')).toHaveText([
    'Ventas netas',
    'Pares vendidos',
    'Gastos operativos',
    'Ganancia estimada',
  ]);
  const breakdown = page.locator('.analytics-report-details');
  const cost = breakdown.getByText('Costo de ventas FIFO', { exact: true }).first();
  await expect(cost).toBeHidden();
  const breakdownButton = breakdown.getByText('Ver desglose', { exact: true });
  await breakdownButton.press('Enter');
  await expect(cost).toBeVisible();
  await withoutOverflow('/reportes');
  await breakdownButton.press('Enter');
  await expect(cost).toBeHidden();
  await cards.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('reportes-360.png') });
  const skip = page.getByRole('link', { name: 'Ir al contenido' });
  await skip.focus();
  await skip.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await withoutOverflow('/reportes');

  await page.goto('/inventario');
  await page.getByRole('link', { name: 'Agregar existencia' }).click();
  await expect(page.getByRole('heading', { name: 'Agregar existencia' })).toBeVisible();
  await expect(page.getByLabel('1 USD = X USD')).toHaveCount(0);
  await expect(page.getByLabel('Factura o referencia')).toBeHidden();
  await page.getByText('Factura, envío y notas', { exact: true }).click();
  await expect(page.getByLabel('Factura o referencia')).toBeVisible();
  const notes = page.getByLabel('Observaciones');
  await notes.fill('Revisión de compra');
  await expect(notes).toHaveAccessibleDescription('18 de 2000 caracteres');
  expect(
    await notes.evaluate((control) => control.getBoundingClientRect().height),
  ).toBeGreaterThanOrEqual(90);
  await expect(notes).toHaveCSS('resize', 'vertical');
  await notes.clear();
  await page.getByText('Factura, envío y notas', { exact: true }).click();
  await page.getByRole('button', { name: 'Crear proveedor' }).click();
  const supplierEditor = page.getByRole('dialog', { name: 'Nuevo proveedor' });
  await supplierEditor.getByRole('button', { name: 'Crear proveedor' }).click();
  const supplierName = supplierEditor.getByLabel('Nombre', { exact: true });
  await expect(supplierName).toHaveAttribute('aria-invalid', 'true');
  await expect(supplierName).toBeFocused();
  const dialogBounds = await supplierEditor.boundingBox();
  expect(dialogBounds!.x).toBeGreaterThanOrEqual(0);
  expect(dialogBounds!.x + dialogBounds!.width).toBeLessThanOrEqual(360);
  await page.screenshot({ path: testInfo.outputPath('formulario-proveedor-360.png') });
  await supplierEditor.getByRole('button', { name: 'Cancelar' }).click();
  await expect(supplierEditor).toBeHidden();
  await choose(page, page.getByLabel('Proveedor', { exact: true }), supplier.name, supplier.name);
  await choose(page, page.getByLabel('Moneda de la compra'), /^COP/);
  await page.getByRole('button', { name: 'Cargar tasa registrada' }).click();
  const rate = page.getByLabel('1 USD = X COP');
  await expect(rate).toHaveValue('4000');
  await expect(rate).toHaveAccessibleDescription(/Tasa registrada desde/);
  await choose(page, page.getByLabel('Origen del modelo'), 'Crear modelo');
  await page.getByLabel('Nombre del modelo').fill('Legend móvil ' + user.key);
  await choose(page, page.getByLabel('Origen de la marca'), 'Crear marca');
  await page.getByLabel('Marca', { exact: true }).fill('Marca móvil ' + user.key);
  const sizePicker = page.getByRole('group', { name: 'Tallas y cantidades' });
  const sizeEntries = page.getByRole('list', { name: 'Tallas seleccionadas' });
  await expect(sizeEntries).toHaveCount(0);
  await page.getByRole('button', { name: 'Marcar todas', exact: true }).click();
  await expect(sizePicker.getByRole('checkbox', { checked: true })).toHaveCount(17);
  await page.getByRole('button', { name: 'Desmarcar todas', exact: true }).click();
  await expect(sizeEntries).toHaveCount(0);
  await page.getByRole('checkbox', { name: '38', exact: true }).check();
  await page.getByRole('checkbox', { name: '39', exact: true }).check();
  await page.getByLabel('Cantidad común').fill('2');
  await page.getByLabel('Costo unitario común').fill('80000');
  await page.getByLabel('Precio común en USD').fill('45');
  await page.getByRole('button', { name: 'Aplicar a marcadas' }).click();
  await page.getByLabel('Cantidad talla 39').fill('1');
  await expect(sizeEntries.getByRole('heading')).toHaveText(['Talla 38', 'Talla 39']);
  await expect(
    sizePicker.getByRole('checkbox', { name: '39', exact: true }),
  ).toHaveAccessibleDescription('1 a ingresar');
  await expect(page.getByLabel('Cantidad talla 38')).toHaveValue('2');
  await sizePicker.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('selector-tallas-360.png') });
  await expect(page.getByLabel('Costo unitario talla 39')).toHaveValue('80000');
  await page.getByRole('button', { name: 'Calcular importes' }).click();
  const entrySummary = page.getByRole('complementary', { name: 'Resumen de la entrada' });
  await expect(entrySummary.getByText('240.000 COP', { exact: true }).first()).toBeVisible();
  await expect(entrySummary.getByText('60,00 USD', { exact: true })).toBeVisible();
  const size38 = sizeEntries.getByRole('group', { name: 'Talla 38', exact: true });
  const quantity38 = size38.getByLabel('Cantidad talla 38');
  const cost38 = size38.getByLabel('Costo unitario talla 38');
  for (const width of [320, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    await withoutOverflow('/inventario/agregar');
    await expect(cost38).toHaveValue('80000');
    const quantityBox = (await quantity38.boundingBox())!;
    const costBox = (await cost38.boundingBox())!;
    expect(costBox.width).toBeGreaterThanOrEqual(100);
    if (width === 320) expect(costBox.y).toBeGreaterThanOrEqual(quantityBox.y + quantityBox.height);
    else expect(costBox.y).toBe(quantityBox.y);
    await size38.evaluate((entry) => entry.scrollIntoView({ block: 'start' }));
    const headerBox = (await page.getByRole('banner').boundingBox())!;
    const entryBox = (await size38.boundingBox())!;
    expect(entryBox.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height);
    await size38.screenshot({ path: testInfo.outputPath('talla-38-' + width + '.png') });
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await quantity38.scrollIntoViewIfNeeded();
  await withoutOverflow('/inventario/agregar');
  await page.screenshot({ path: testInfo.outputPath('matriz-360.png') });

  await page.getByRole('button', { name: 'Continuar a recepción' }).click();
  await expect(page.getByRole('heading', { name: 'Detalle de compra' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar recepción' }).click();
  const reception = page.getByRole('dialog', { name: 'Confirmar recepción' });
  await reception.getByRole('button', { name: 'Confirmar recepción' }).click();
  await expect(reception).not.toBeVisible();
  await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
  await page.goto('/compras');
  await page.getByRole('textbox', { name: 'Buscar proveedor o referencia' }).fill(supplier.name);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const purchasesTable = page.getByRole('region', { name: 'Tabla de compras' });
  const currentPurchase = purchasesTable.getByRole('row').filter({ hasText: supplier.name });
  await expect(page.locator('.purchase-list-table')).toHaveAttribute('aria-busy', 'false');
  const listedCost = currentPurchase.getByRole('cell', { name: /240\.000 COP/ });
  await expect(listedCost.getByText('240.000 COP', { exact: true })).toBeVisible();
  await expect(listedCost.getByText('60,00 USD', { exact: true })).toBeVisible();
  await expect(currentPurchase.getByText('3 pares · COP', { exact: true })).toBeVisible();
  await expect
    .poll(() => purchasesTable.evaluate((region) => region.scrollWidth - region.clientWidth))
    .toBeLessThanOrEqual(1);
  await expect(page.locator('.purchase-list-table .p-datatable-mask')).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath('compras-360.png') });

  await page.goto('/inventario');
  await page.getByRole('textbox', { name: 'Buscar por marca, modelo o color' }).fill(user.key);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const stockTable = page.getByRole('region', { name: 'Existencias por talla' });
  await expect(stockTable.getByRole('columnheader')).toHaveText([
    'Producto',
    'Disponibles',
    'Precio',
  ]);
  const availability = stockTable
    .getByRole('columnheader', { name: 'Disponibles', exact: true })
    .locator('.p-datatable-column-title');
  expect(
    await availability.evaluate((label) => label.getBoundingClientRect().height),
  ).toBeLessThanOrEqual(20);
  await expect
    .poll(() => stockTable.evaluate((region) => region.scrollWidth - region.clientWidth))
    .toBeLessThanOrEqual(1);
  const received = page.getByRole('row').filter({ hasText: 'Legend móvil ' + user.key });
  await expect(received).toHaveCount(2, { timeout: 12_000 });
  for (const [size, quantity] of [
    ['38', '2'],
    ['39', '1'],
  ] as const) {
    const row = received.filter({ has: page.getByText('Talla ' + size, { exact: true }) });
    await expect(row.locator('.inventory-stock-value')).toHaveText(quantity);
  }
  await page.setViewportSize({ width: 768, height: 800 });
  await expect(stockTable.getByRole('columnheader', { name: 'Talla', exact: true })).toBeVisible();
  await expect(received.getByText('Talla 38', { exact: true })).toBeHidden();
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(page.locator('.inventory-table .p-datatable-mask')).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath('existencias-360.png') });
  await received.getByRole('button', { name: /Ver detalle de .*talla 38/ }).click();
  const stockDetails = page.getByRole('dialog', { name: 'Detalle de existencias' });
  await expect(stockDetails.getByText('Pares en tienda')).toBeVisible();
  await expect(stockDetails.locator('dd').first()).toHaveText('2');
  await expect(stockDetails.getByText('Costo FIFO por par')).toBeVisible();
  await stockDetails.getByRole('button', { name: 'Ver movimientos' }).click();
  const movements = page.getByRole('dialog', { name: 'Movimientos de stock' });
  await expect(movements.getByText('Recepción · +2')).toBeVisible();

  const customer = await createContact(page.request, '/customers', 'Cliente móvil ' + user.key);
  await page.goto('/apartados/nuevo');
  const location = page.getByRole('navigation', { name: 'Ubicación' });
  await expect(location.locator('[aria-current="page"]')).toHaveText('Nuevo apartado');
  await expect(location.locator('.workspace-parent')).toBeHidden();
  await page.getByLabel('Modelo, marca o color').fill(user.key);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const selectedSize = page.getByRole('button', {
    name: 'Agregar Legend móvil ' + user.key + ', talla 38',
  });
  await expect(selectedSize).toBeVisible();
  await choose(page, page.getByLabel('Cliente', { exact: true }), customer.name, customer.name);
  await selectedSize.click();
  let submitted: unknown;
  let savedId: string | undefined;
  await page.route('**/api/v1/layaways', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    if (submitted) {
      expect(route.request().postDataJSON()).toEqual(submitted);
      return route.continue();
    }
    submitted = route.request().postDataJSON();
    const saved = await route.fetch();
    expect(saved.status()).toBe(201);
    savedId = (await saved.json()).id;
    await route.abort();
  });
  await page.getByRole('button', { name: 'Reservar tallas' }).click();
  await page.getByRole('button', { name: 'Comprobar reserva' }).click();
  await expect(page).toHaveURL(new RegExp(`/apartados/${savedId}$`));
  await page.unroute('**/api/v1/layaways');
  await expect(page.getByText('Saldo pendiente', { exact: true }).locator('..')).toContainText(
    '45,00 USD',
  );
  await expect(page.getByRole('list', { name: 'Productos apartados' })).toContainText('Talla 38');
  await withoutOverflow('/apartados/detalle');
  await page.goto('/apartados');
  const layawayTable = page
    .locator('.sale-responsive-table')
    .getByRole('region', { name: 'Listado de apartados' });
  const savedRow = layawayTable.getByRole('row').filter({ hasText: customer.name });
  await expect(savedRow.getByText(customer.name, { exact: true })).toBeVisible();
  await expect(
    savedRow.getByText('Activo', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect
    .poll(() => layawayTable.evaluate((region) => region.scrollWidth - region.clientWidth))
    .toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath('apartados-con-saldo-360.png') });

  for (const [route, title] of [
    ['/inventario', 'Existencias'],
    ['/ventas/pos', 'Punto de venta'],
    ['/apartados/nuevo', 'Nuevo apartado'],
    ['/finanzas/diario', 'Reporte diario'],
    ['/catalogo', 'Catálogo PDF'],
  ] as const) {
    await page.goto(route);
    await expect(page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Ayuda sobre ' + title, exact: true }),
    ).toBeVisible();
    await withoutOverflow(route);
  }
  await page.goto('/finanzas/movimientos');
  await expect(page.getByLabel('Cuenta de caja')).toBeHidden();
  await page.getByText('Más filtros', { exact: true }).press('Enter');
  await expect(page.getByLabel('Cuenta de caja')).toBeVisible();
  await withoutOverflow('/finanzas/movimientos');

  await page.goto('/apartados');
  const filters = page.getByRole('search', { name: 'Filtrar apartados' });
  const search = filters.getByRole('searchbox', { name: 'Número, cliente o modelo' });
  const status = filters.getByRole('combobox', { name: 'Estado' });
  const overdue = filters.getByRole('checkbox', { name: 'Vencidos sin cerrar' });
  await search.fill('QA');
  await status.selectOption('PAID');
  await overdue.focus();
  await overdue.press('Space');
  await expect(overdue).toBeChecked();
  const filtered = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === '/api/v1/layaways' &&
      url.searchParams.get('q') === 'QA' &&
      url.searchParams.get('status') === 'PAID' &&
      url.searchParams.get('overdue') === 'true'
    );
  });
  await filters.getByRole('button', { name: 'Filtrar' }).click();
  expect((await filtered).ok()).toBe(true);
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const statusBox = (await status.boundingBox())!;
    const checkboxBox = (await filters.locator('.activity-check').boundingBox())!;
    expect(
      checkboxBox.x >= statusBox.x + statusBox.width ||
        checkboxBox.y >= statusBox.y + statusBox.height,
    ).toBe(true);
    await withoutOverflow('/apartados');
    await page.screenshot({ path: testInfo.outputPath(`apartados-${width}.png`) });
  }
});
