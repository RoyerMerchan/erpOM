import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { inventoryRowSchema, pageSchema, purchaseDetailSchema } from '@max-sport/shared';
import { create, createContact, login, read, staff } from './support';

const widths = [320, 360, 390, 768, 900, 901, 1024, 1366, 1440, 1920];
const screenshotWidths = new Set([320, 360, 768, 1024, 1440]);
const routes = [
  '/dashboard',
  '/ventas/pos',
  '/ventas',
  '/devoluciones',
  '/apartados',
  '/apartados/nuevo',
  '/inventario',
  '/inventario/variantes',
  '/inventario/modelos',
  '/inventario/marcas',
  '/inventario/agregar',
  '/compras',
  '/compras/por-pagar',
  '/catalogo',
  '/clientes',
  '/proveedores',
  '/finanzas',
  '/finanzas/cuentas',
  '/finanzas/tasas',
  '/finanzas/movimientos',
  '/finanzas/ingresos-egresos',
  '/finanzas/gastos',
  '/finanzas/por-cobrar',
  '/finanzas/por-pagar',
  '/finanzas/rentabilidad',
  '/finanzas/diario',
  '/finanzas/nuevo',
  '/reportes',
  '/usuarios',
  '/usuarios/roles',
  '/cuenta',
  '/configuracion',
  '/configuracion/monedas',
  '/auditoria',
  '/sin-acceso',
];
const detailSources = new Map([
  ['/ventas', '/ventas/'],
  ['/compras', '/compras/'],
  ['/apartados', '/apartados/'],
  ['/devoluciones', '/devoluciones/'],
  ['/finanzas/gastos', '/finanzas/registro/'],
]);
const screenshots = new Set([
  '/login',
  '/dashboard',
  '/ventas/pos',
  '/apartados',
  '/inventario',
  '/compras',
  '/catalogo',
  '/finanzas',
  '/reportes',
  '/usuarios',
]);

test('revisa las pantallas y diálogos del ERP en móvil, tableta y escritorio', async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  const results: {
    route: string;
    width: number;
    height: number;
    overflow: number;
    dialog?: boolean;
  }[] = [];
  const runtimeErrors: string[] = [];
  const details = new Map<string, string>();
  page.on('pageerror', (error) => runtimeErrors.push(error.message));

  const check = async (route: string) => {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page
        .locator('html')
        .evaluate((root) => root.scrollWidth - root.clientWidth);
      results.push({ route, width, height: 900, overflow });
      expect.soft(overflow, route + ' a ' + width + ' px').toBeLessThanOrEqual(1);
      if (screenshots.has(route) && screenshotWidths.has(width)) {
        await page.screenshot({
          path: testInfo.outputPath(route.slice(1).replaceAll('/', '-') + '-' + width + '.png'),
          animations: 'disabled',
        });
      }
    }
  };

  try {
    await page.goto('/login');
    await expect(page.getByLabel('Usuario', { exact: true })).toBeVisible();
    await check('/login');
    const operator = await staff('SUPERUSER');
    await login(page, operator);
    for (const route of routes) {
      await page.setViewportSize({ width: 360, height: 900 });
      await page.goto(route);
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
      expect.soft(new URL(page.url()).pathname).toBe(route);
      await page.waitForLoadState('networkidle');
      const prefix = detailSources.get(route);
      if (prefix) {
        const links = await page
          .getByRole('main')
          .locator('a[href]')
          .evaluateAll((items) => items.map((item) => item.getAttribute('href') ?? ''));
        const match = links.find(
          (url) => url.startsWith(prefix) && /^[a-f0-9-]{36}$/.test(url.slice(prefix.length)),
        );
        if (match) details.set(route, match);
      }
      await check(route);
    }
    const supplier = await createContact(
      page.request,
      '/suppliers',
      'Proveedor UI ' + operator.key,
    );
    const draft = await create(
      page.request,
      '/purchases',
      {
        supplierId: supplier.id,
        documentAt: new Date().toISOString(),
        currencyCode: 'USD',
        groups: [
          {
            model: {
              mode: 'new',
              name: 'Modelo UI ' + operator.key,
              brand: { mode: 'new', name: 'Marca UI ' + operator.key },
            },
            lines: [{ size: 38, quantity: 1, unitCostOriginal: '20', salePriceUsd: '45' }],
          },
        ],
      },
      purchaseDetailSchema,
    );
    const dynamic = [...details.values(), '/compras/' + draft.id + '/editar'];
    const sale = details.get('/ventas');
    if (sale) dynamic.push('/devoluciones/nueva/' + sale.split('/').at(-1));
    const inventory = await read(page.request, '/inventory', pageSchema(inventoryRowSchema), {
      limit: '1',
      stock: 'AVAILABLE',
    });
    if (inventory.items[0]) dynamic.push('/inventario/agregar/' + inventory.items[0].id);
    for (const route of dynamic) {
      await page.setViewportSize({ width: 360, height: 900 });
      await page.goto(route);
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
      expect.soft(new URL(page.url()).pathname).toBe(route);
      await page.waitForLoadState('networkidle');
      await check(route);
    }

    await page.goto('/ventas/pos');
    const productSearch = page.getByRole('searchbox', { name: 'Modelo, marca o color' });
    const sizeFilter = page.getByLabel('Talla', { exact: true });
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const searchBox = (await productSearch.boundingBox())!;
      const sizeBox = (await sizeFilter.boundingBox())!;
      expect.soft(searchBox.width, 'Búsqueda del POS a ' + width + ' px').toBeGreaterThan(190);
      if (width === 1440) expect.soft(sizeBox.y).toBe(searchBox.y);
      else expect.soft(sizeBox.y).toBeGreaterThanOrEqual(searchBox.y + searchBox.height);
    }

    for (const [route, action] of [
      ['/clientes', 'Nuevo cliente'],
      ['/proveedores', 'Nuevo proveedor'],
      ['/usuarios', 'Nuevo usuario'],
      ['/inventario/variantes', 'Preparar talla de catálogo'],
      ['/finanzas/gastos', 'Categorías'],
    ] as const) {
      await page.goto(route);
      await page.getByRole('button', { name: action, exact: true }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      const dialogSizes = widths.map((width) => ({ width, height: 760 }));
      dialogSizes.push({ width: 320, height: 430 }, { width: 667, height: 375 });
      for (const { width, height } of dialogSizes) {
        await page.setViewportSize({ width, height });
        const box = await dialog.boundingBox();
        const inside =
          !!box &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= width + 1 &&
          box.y + box.height <= height + 1;
        results.push({ route, width, height, overflow: 0, dialog: inside });
        expect.soft(inside, action + ' a ' + width + ' × ' + height + ' px').toBe(true);
        if (height < 500 && route === '/clientes') {
          await expect(
            dialog.getByRole('button', { name: 'Guardar', exact: true }),
          ).toBeInViewport();
        }
      }
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
    expect.soft(runtimeErrors).toEqual([]);
  } finally {
    await writeFile(
      testInfo.outputPath('matriz-responsive.json'),
      JSON.stringify(results, null, 2),
    );
  }
});

test('el catálogo de clientes mantiene creación, edición, búsqueda y paginación', async ({
  page,
}) => {
  const operator = await staff('ADMIN');
  await login(page, operator);
  const prefix = 'Cliente UI ' + operator.key;
  for (let index = 1; index <= 25; index++) {
    await createContact(page.request, '/customers', prefix + ' ' + index);
  }
  await page.goto('/clientes');
  await page.getByRole('button', { name: 'Nuevo cliente', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre', { exact: true }).fill(prefix + ' creado');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog).toBeHidden();
  const search = page.getByRole('textbox', { name: 'Buscar por nombre, documento o contacto' });
  await search.fill(prefix);
  await search.press('Enter');
  await expect(
    page.getByText('26 registros · Página 1 de 2 · 25 por página', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Página siguiente', exact: true }).click();
  await expect(
    page.getByText('26 registros · Página 2 de 2 · 25 por página', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Página anterior', exact: true }).click();
  await expect(
    page.getByText('26 registros · Página 1 de 2 · 25 por página', { exact: true }),
  ).toBeVisible();
  await search.fill(prefix + ' creado');
  await search.press('Enter');
  const created = page.getByRole('row').filter({ hasText: prefix + ' creado' });
  await created.getByRole('button', { name: 'Editar', exact: true }).click();
  await dialog.getByLabel('Nombre', { exact: true }).fill(prefix + ' editado');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog).toBeHidden();
  await search.fill(prefix + ' editado');
  await search.press('Enter');
  await expect(page.getByRole('row').filter({ hasText: prefix + ' editado' })).toBeVisible();
});
