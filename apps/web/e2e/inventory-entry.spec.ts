import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  inventoryRowSchema,
  pageSchema,
  purchaseDetailSchema,
  purchaseSummarySchema,
  variantRecord,
} from '@max-sport/shared';
import { choose, create, createContact, login, read, staff } from './support';

test('una reposición conserva el código de la talla y se registra en Compras', async ({
  page,
  browser,
}, testInfo) => {
  const user = await staff('ADMIN');
  await login(page, user);
  const api = page.request;
  const supplier = await createContact(api, '/suppliers', 'Proveedor stock ' + user.key);
  const model = 'Modelo stock ' + user.key;
  const draft = await create(
    api,
    '/purchases',
    {
      supplierId: supplier.id,
      documentAt: new Date().toISOString(),
      currencyCode: 'USD',
      groups: [
        {
          model: {
            mode: 'new',
            name: model,
            brand: { mode: 'new', name: 'Marca stock ' + user.key },
          },
          lines: [{ size: 38, quantity: 1, unitCostOriginal: '20', salePriceUsd: '45' }],
        },
      ],
    },
    purchaseDetailSchema,
  );
  const initialReceipt = await create(
    api,
    '/purchases/' + draft.id + '/receive',
    { operationId: randomUUID(), revision: draft.revision },
    purchaseDetailSchema,
    200,
  );
  const original = initialReceipt.items[0]!;
  const variant = await read(api, '/variants/' + original.variantId, variantRecord);
  await create(
    api,
    '/variants',
    {
      modelId: variant.modelId,
      size: 39,
      color: 'Azul',
      sku: 'QA-39-' + user.key.toUpperCase(),
      salePriceUsd: '45.00',
      lowStockThreshold: null,
    },
    variantRecord,
  );
  const stock = () => read(api, '/inventory', pageSchema(inventoryRowSchema), { q: model });

  await page.goto('/compras');
  await expect(page.getByRole('link', { name: 'Agregar existencia' })).toHaveAttribute(
    'href',
    '/inventario/agregar?desde=compras',
  );
  await page.goto('/compras/nueva');
  await expect(page.getByRole('heading', { name: 'Agregar existencia' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Volver a compras' })).toBeVisible();
  await choose(page, page.getByLabel('Marca y modelo', { exact: true }), new RegExp(model), model);
  const sizes = page.getByRole('group', { name: 'Tallas y cantidades' });
  const size38 = sizes.getByRole('checkbox', { name: '38', exact: true });
  const size39 = sizes.getByRole('checkbox', { name: '39', exact: true });
  await expect(size38).toHaveAccessibleDescription('1 disponible');
  await expect(size39).toHaveAccessibleDescription('');
  await page.getByLabel('Color (opcional)', { exact: true }).fill('  AZUL ');
  await expect(size39).toHaveAccessibleDescription('Agotada');
  await expect(size38).toHaveAccessibleDescription('');
  await size39.check();
  await expect(size39).toHaveAccessibleDescription('Agotada 1 a ingresar');
  await sizes.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('entrada-escritorio.png') });

  await page.goto('/inventario?' + new URLSearchParams({ q: model }));
  await expect(page.getByRole('link', { name: 'Agregar existencia' })).toHaveAttribute(
    'href',
    '/inventario/agregar',
  );
  await expect(
    page
      .getByRole('navigation', { name: 'Secciones del módulo' })
      .getByRole('link', { name: 'Tallas y SKU' }),
  ).toHaveAttribute('href', '/inventario/variantes');
  await expect(page.getByText(original.sku, { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('inventario-escritorio.png') });
  const inventoryRoute = new URL(page.url()).pathname + new URL(page.url()).search;
  await page.getByRole('link', { name: 'Tallas y SKU' }).click();
  await expect(page.getByRole('heading', { name: 'Tallas y SKU' })).toBeVisible();
  const catalogRow = page.getByRole('row').filter({ hasText: original.sku });
  await expect(catalogRow).toContainText(model);
  await expect(catalogRow).toContainText('45,00 USD');
  await catalogRow.getByRole('button', { name: 'Ver', exact: true }).click();
  await page.getByRole('link', { name: 'Ver existencias' }).click();
  await expect(page).toHaveURL(/\/inventario\?q=/);
  await page.goto(inventoryRoute);
  await page
    .getByRole('button', {
      name: 'Ver detalle de Marca stock ' + user.key + ' ' + model + ', talla 38',
    })
    .click();
  const details = page.getByRole('dialog', { name: 'Detalle de existencias' });
  await expect(details.getByRole('link', { name: 'Ver código y precio' })).toHaveAttribute(
    'href',
    '/inventario/variantes?q=' + original.sku,
  );
  await details.getByRole('link', { name: 'Agregar más pares' }).click();
  await expect(page.getByRole('heading', { name: 'Agregar más pares' })).toBeVisible();
  await expect(page.getByText('Talla 38', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Precio de venta en USD')).toHaveValue('45.00');
  await expect(page.getByLabel('Origen del modelo')).toHaveCount(0);
  await choose(page, page.getByLabel('Proveedor', { exact: true }), supplier.name, supplier.name);
  await page.getByLabel('Pares recibidos').fill('2');
  await page.getByLabel('Costo por par en USD').fill('21');
  await page.getByRole('button', { name: 'Continuar a recepción' }).click();
  await expect(page.getByRole('heading', { name: 'Detalle de compra' })).toBeVisible();
  expect((await stock()).items[0]?.physical).toBe(1);

  const path = new URL(page.url()).pathname;
  await page.getByRole('button', { name: 'Confirmar recepción' }).click();
  await page
    .getByRole('dialog', { name: 'Confirmar recepción' })
    .getByRole('button', { name: 'Confirmar recepción' })
    .click();
  await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
  expect((await stock()).items).toMatchObject([
    { id: original.variantId, sku: original.sku, size: 38, physical: 3, available: 3 },
    { size: 39, color: 'Azul', physical: 0, available: 0 },
  ]);
  const purchases = await read(api, '/purchases', pageSchema(purchaseSummarySchema), {
    q: supplier.name,
    status: 'CONFIRMED',
  });
  expect(purchases.items.map(({ id }) => '/compras/' + id).sort()).toEqual(
    [path, '/compras/' + draft.id].sort(),
  );
  await page.goto('/compras');
  await page.getByRole('textbox', { name: 'Buscar proveedor o referencia' }).fill(supplier.name);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const purchasesTable = page.getByRole('region', { name: 'Tabla de compras' });
  const purchaseRow = purchasesTable
    .getByRole('row')
    .filter({ has: page.locator('a[href="' + path + '"]') });
  await expect(purchaseRow).toContainText('42,00 USD');
  await expect(purchaseRow).toContainText('Confirmada');
  await page.screenshot({ path: testInfo.outputPath('compras-escritorio.png') });

  const operator = await staff('INVENTORY');
  const inventoryPage = await browser.newPage({ baseURL: 'http://localhost:4173' });
  try {
    await login(inventoryPage, operator);
    await inventoryPage.goto('/inventario');
    await expect(inventoryPage.getByRole('link', { name: 'Agregar existencia' })).toHaveCount(0);
    await inventoryPage.getByRole('link', { name: 'Preparar talla de catálogo' }).click();
    await expect(
      inventoryPage.getByRole('dialog', { name: 'Preparar talla de catálogo' }),
    ).toBeVisible();
  } finally {
    await inventoryPage.context().close();
  }
});
