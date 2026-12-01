import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  accountRecord,
  analyticsResponseSchema,
  auditRecord,
  catalogPreviewSchema,
  correctionDetail,
  correctionPreview,
  financeCategorySchema,
  financeEntryPreviewSchema,
  financeEntrySchema,
  financeReportSchema,
  inventoryRowSchema,
  layawayDetail,
  pageSchema,
  purchaseDetailSchema,
  rateRecord,
  saleDetailSchema,
  shopRecord,
  variantRecord,
} from '@max-sport/shared';
import { calendarDate } from '../../api/dist/finance/calendar.js';
import { decimal } from '../../api/dist/purchasing/money.js';
import { formatValue } from '../src/analytics/form';
import { formatMoney } from '../src/purchasing/form';
import {
  choose,
  create,
  createContact,
  login,
  parse,
  post,
  read,
  responseAt,
  staff,
} from './support';

test('concilia una compra COP, una venta mixta, un apartado y una devolución', async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const administrator = await staff('ADMIN');
  const key = administrator.key;
  const model = 'Legend QA ' + key;
  const runtimeErrors: string[] = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  await login(page, administrator);
  const api = page.request;
  const shop = await read(api, '/shop', shopRecord);
  const now = new Date();
  const occurredAt = now.toISOString();
  const dates = {
    from: calendarDate(new Date(now.getTime() - 86_400_000), shop.timezone),
    to: calendarDate(new Date(now.getTime() + 86_400_000), shop.timezone),
  };
  const range = { period: 'RANGE', ...dates };
  const initial = await read(api, '/finance/report', financeReportSchema, range);

  const supplier = await createContact(api, '/suppliers', 'Proveedor QA ' + key);
  const customer = await createContact(api, '/customers', 'Cliente QA ' + key);
  const account = (currencyCode: string, kind: string) =>
    create(
      api,
      '/accounts',
      { name: 'Caja ' + currencyCode + ' QA ' + key, currencyCode, kind },
      accountRecord,
    );
  const [cop, ves, usdt, usd] = await Promise.all([
    account('COP', 'BANK'),
    account('VES', 'MOBILE'),
    account('USDT', 'CRYPTO'),
    account('USD', 'CASH'),
  ]);
  await create(
    api,
    '/rates',
    {
      currencyCode: 'COP',
      unitsPerUsd: '4000',
      effectiveAt: new Date(now.getTime() - 60_000).toISOString(),
    },
    rateRecord,
  );

  const draft = await create(
    api,
    '/purchases',
    {
      supplierId: supplier.id,
      currencyCode: 'COP',
      documentAt: occurredAt,
      reference: key,
      unitsPerUsd: '4000',
      groups: [
        {
          model: { mode: 'new', name: model, brand: { mode: 'new', name: 'Marca QA ' + key } },
          lines: [
            { size: 38, quantity: 3, unitCostOriginal: '80000', salePriceUsd: '45' },
            { size: 39, quantity: 5, unitCostOriginal: '80000', salePriceUsd: '50' },
            { size: 40, quantity: 7, unitCostOriginal: '84000', salePriceUsd: '55' },
          ],
        },
      ],
    },
    purchaseDetailSchema,
  );
  expect(draft.status).toBe('DRAFT');
  expect(draft.preview).toMatchObject({
    totalOriginal: '1228000',
    totalUsd: '307.00',
    pairCount: 15,
  });
  const stock = () => read(api, '/inventory', pageSchema(inventoryRowSchema), { q: model });
  expect((await stock()).items).toHaveLength(0);

  const receivePath = '/purchases/' + draft.id + '/receive';
  const receiptInput = { operationId: randomUUID(), revision: draft.revision };
  const [received, retried] = await Promise.all([
    create(api, receivePath, receiptInput, purchaseDetailSchema, 200),
    create(api, receivePath, receiptInput, purchaseDetailSchema, 200),
  ]);
  expect(received.items.map((item) => item.costs?.unitCostUsd)).toEqual(['20', '20', '21']);
  expect(retried.items.map(({ id }) => id)).toEqual(received.items.map(({ id }) => id));
  const bySize = (size: number) => {
    const item = received.items.find((line) => line.size === size);
    if (!item) throw new Error('Falta una talla recibida.');
    return item;
  };
  const currentVariant = await read(api, '/variants/' + bySize(38).variantId, variantRecord);
  const paid = await create(
    api,
    '/purchases/' + draft.id + '/payments',
    {
      operationId: randomUUID(),
      accountId: cop.id,
      paidAt: occurredAt,
      amountOriginal: '40000',
      unitsPerUsd: '4000',
    },
    purchaseDetailSchema,
    200,
  );
  expect(paid.financial?.balanceUsd).toBe('297.00');
  await create(
    api,
    '/rates',
    { currencyCode: 'COP', unitsPerUsd: '4100', effectiveAt: occurredAt },
    rateRecord,
  );
  const historical = await read(api, '/purchases/' + draft.id, purchaseDetailSchema);
  expect(historical.financial).toMatchObject({ totalUsd: '307.00', unitsPerUsd: '4000' });

  await page.goto('/ventas/pos');
  const catalog = page.getByRole('region', { name: 'Productos disponibles' });
  const checkout = page.getByRole('region', { name: 'Carrito' });
  await expect(checkout.getByLabel('Cliente', { exact: true })).toBeVisible();
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect
    .poll(async () => {
      const [productsBox, checkoutBox] = await Promise.all([
        catalog.boundingBox(),
        checkout.boundingBox(),
      ]);
      return !!productsBox && !!checkoutBox && checkoutBox.x >= productsBox.x + productsBox.width;
    })
    .toBe(true);
  await page.setViewportSize(viewport);
  await page.getByLabel('Modelo, marca o color').fill(model);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  for (const size of [38, 40]) {
    await page
      .getByRole('button', { name: 'Agregar ' + model + ', talla ' + size, exact: true })
      .click();
  }
  const firstLine = checkout.locator('.pos-line').first();
  await firstLine.getByLabel('Cantidad', { exact: true }).fill('2');
  await expect(
    checkout.getByText('Subtotal estimado', { exact: true }).locator('..'),
  ).toContainText('145,00 USD');
  await firstLine.getByLabel('Cantidad', { exact: true }).fill('1');
  await page.getByRole('button', { name: 'Crear cliente', exact: true }).click();
  const customerEditor = page.getByRole('dialog', { name: 'Crear cliente' });
  await customerEditor.getByRole('button', { name: 'Guardar y seleccionar' }).click();
  await expect(customerEditor.getByLabel('Nombre', { exact: true })).toHaveAccessibleDescription(
    'Ingresa el nombre del cliente.',
  );
  await customerEditor.getByRole('button', { name: 'Cancelar' }).click();
  await expect(customerEditor).toBeHidden();
  await choose(page, checkout.getByLabel('Cliente', { exact: true }), customer.name, customer.name);
  const discounted = page
    .locator('article')
    .filter({ has: page.getByRole('button', { name: 'Quitar ' + model + ', talla 40' }) });
  await discounted.getByText('Descuento de línea', { exact: true }).click();
  await choose(page, discounted.getByLabel('Tipo de descuento'), 'Importe fijo');
  await discounted.getByLabel('Importe', { exact: true }).fill('10');

  const tender = (index: number) => page.locator('.pos-tender').nth(index);
  await choose(page, tender(0).getByLabel('Cuenta de cobro'), cop.name, cop.name);
  await tender(0).getByLabel('Importe en COP').fill('160000');
  await tender(0).getByLabel('1 USD equivale a COP').fill('4000');
  const reference = tender(0).locator('summary').filter({ hasText: 'Referencia del cobro' });
  await reference.click();
  await tender(0).getByLabel('Referencia del cobro', { exact: true }).fill(key);
  await reference.click();
  await expect(tender(0).getByLabel('Referencia del cobro', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Agregar cobro' }).click();
  await choose(page, tender(1).getByLabel('Cuenta de cobro'), ves.name, ves.name);
  await tender(1).getByLabel('Importe en Bs (VES)').fill('2000');
  await tender(1).getByLabel('1 USD equivale a Bs (VES)').fill('40');
  await page.getByRole('button', { name: 'Calcular venta' }).click();
  const quotedTotal = page.getByText('Total de la venta', { exact: true });
  await expect(quotedTotal).toBeVisible();
  await expect(quotedTotal.locator('..')).toContainText('90,00 USD');
  const copSummary = tender(0).locator('.tender-cashier-summary');
  const vesSummary = tender(1).locator('.tender-cashier-summary');
  await expect(copSummary).toContainText('Banco');
  await expect(copSummary).toContainText('40,00 USD');
  await expect(vesSummary).toContainText('Pago móvil');
  await expect(vesSummary).toContainText('50,00 USD');
  await expect(checkout.getByText('Descuentos', { exact: true }).locator('..')).toContainText(
    '10,00 USD',
  );
  await quotedTotal.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('pos-cobro-escritorio.png') });
  await tender(1).getByLabel('Importe en Bs (VES)').fill('1600');
  await expect(quotedTotal).toBeHidden();
  await expect(copSummary.getByText('Equivalente en USD')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Confirmar venta' })).toBeDisabled();
  await page.getByRole('button', { name: 'Calcular venta' }).click();
  await expect(page.getByText('Falta cobrar', { exact: true }).locator('..')).toContainText(
    '10,00 USD',
  );
  await tender(1).getByLabel('Importe en Bs (VES)').fill('2400');
  await page.getByRole('button', { name: 'Calcular venta' }).click();
  await expect(checkout.getByText('Vuelto necesario', { exact: true }).locator('..')).toContainText(
    '10,00 USD',
  );
  await page.getByRole('button', { name: 'Registrar vuelto' }).click();
  await choose(page, tender(2).getByLabel('Cuenta de efectivo'), usd.name, usd.name);
  await tender(2).getByLabel('Importe en USD').fill('10');
  await page.getByRole('button', { name: 'Calcular venta' }).click();
  await expect(checkout.getByText('Vuelto ingresado', { exact: true }).locator('..')).toContainText(
    '10,00 USD',
  );
  await expect(page.getByRole('button', { name: 'Confirmar venta' })).toBeEnabled();
  await page.getByRole('button', { name: 'Quitar vuelto' }).click();
  await tender(1).getByLabel('Importe en Bs (VES)').fill('2000');
  await page.getByRole('button', { name: 'Calcular venta' }).click();
  await page.setViewportSize({ width: 360, height: 800 });
  await catalog.getByRole('link', { name: /Ver carrito/ }).click();
  await expect(checkout.getByRole('heading', { name: 'Carrito' })).toBeInViewport();
  const horizontalOverflow = () =>
    page.locator('html').evaluate((root) => root.scrollWidth - root.clientWidth);
  await expect.poll(horizontalOverflow).toBeLessThanOrEqual(1);
  await quotedTotal.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('pos-cobro-360.png') });
  await page.getByRole('button', { name: 'Confirmar venta' }).click();
  const completed = responseAt(page, '/sales');
  await page
    .getByRole('alertdialog', { name: 'Confirmar venta' })
    .getByRole('button', { name: 'Registrar venta' })
    .click();
  const confirmation = await completed;
  const sale = await parse(confirmation, saleDetailSchema, 201);
  expect(sale.customerName).toBe(customer.name);
  expect(sale.tenders.find(({ currencyCode }) => currencyCode === 'COP')?.reference).toBe(key);
  expect(sale).toMatchObject({ totalUsd: '90.00', cogsUsd: '41.00', grossProfitUsd: '49.00' });
  expect(sale.tenders.map(({ currencyCode, amountUsd }) => [currencyCode, amountUsd])).toEqual([
    ['COP', '40.00'],
    ['VES', '50.00'],
  ]);
  await expect(page).toHaveURL(new RegExp('/ventas/' + sale.id + '$'));
  await expect.poll(horizontalOverflow).toBeLessThanOrEqual(1);
  await page.goto('/ventas');
  const history = page.getByRole('region', { name: 'Historial de ventas' });
  await expect(history.getByRole('link', { name: sale.receiptNumber })).toBeVisible();
  await expect
    .poll(() => history.evaluate((region) => region.scrollWidth - region.clientWidth))
    .toBeLessThanOrEqual(1);
  await page.setViewportSize(viewport);
  const exactRetry = await create(
    api,
    '/sales',
    confirmation.request().postDataJSON(),
    saleDetailSchema,
  );
  expect(exactRetry.id).toBe(sale.id);

  const layaway = await create(
    api,
    '/layaways',
    {
      operationId: randomUUID(),
      customerId: customer.id,
      items: [{ variantId: bySize(39).variantId, quantity: 1 }],
      payments: [{ accountId: usdt.id, amountOriginal: '10', unitsPerUsd: '1' }],
    },
    layawayDetail,
  );
  expect(layaway.balanceUsd).toBe('40.00');
  expect((await stock()).items.find(({ size }) => size === 39)).toMatchObject({
    physical: 5,
    reserved: 1,
    available: 4,
  });
  expect(
    (await read(api, '/finance/report', financeReportSchema, range)).recognition.salesCount,
  ).toBe(initial.recognition.salesCount + 1);
  const layawayPath = '/layaways/' + layaway.id;
  await page.goto('/apartados/' + layaway.id);
  await expect(page.getByText('Saldo pendiente', { exact: true }).locator('..')).toContainText(
    '40,00 USD',
  );
  await expect(page.getByText('Anticipos recibidos', { exact: true }).locator('..')).toContainText(
    '10,00 USD',
  );
  const paymentForm = page.getByRole('region', { name: 'Registrar abono' });
  await choose(page, paymentForm.getByLabel('Cuenta de cobro'), cop.name, cop.name);
  await paymentForm.getByLabel('Importe en COP').fill('160000');
  await paymentForm.getByLabel('1 USD equivale a COP').fill('4000');
  const settlementResponse = responseAt(page, layawayPath + '/payments');
  await paymentForm.getByRole('button', { name: 'Guardar abono' }).click();
  const settled = await parse(await settlementResponse, layawayDetail, 200);
  expect(settled.status).toBe('PAID');
  await expect(page.getByText('Pagado, pendiente de entrega', { exact: true })).toBeVisible();
  await expect(page.getByText('Saldo pendiente', { exact: true }).locator('..')).toContainText(
    '0,00 USD',
  );
  await page.screenshot({ path: testInfo.outputPath('apartado-pagado.png') });
  await page.getByRole('button', { name: 'Confirmar entrega' }).click();
  const deliveryResponse = responseAt(page, layawayPath + '/deliver');
  await page
    .getByRole('alertdialog', { name: 'Entregar apartado' })
    .getByRole('button', { name: 'Entregar', exact: true })
    .click();
  const delivered = await parse(await deliveryResponse, layawayDetail, 200);
  expect(delivered.status).toBe('DELIVERED');
  await expect(page.getByRole('link', { name: 'Ver comprobante' })).toBeVisible();
  const relatedSale = await read(api, '/sales/' + delivered.saleId, saleDetailSchema);
  expect(relatedSale.tenders.map(({ kind, amountUsd }) => [kind, amountUsd])).toEqual([
    ['ADVANCE', '10.00'],
    ['ADVANCE', '40.00'],
  ]);

  const returning = sale.items.find(({ size }) => size === 38);
  if (!returning) throw new Error('Falta el par vendido que se devuelve.');
  const correction = {
    saleId: sale.id,
    reason: 'Devolución QA ' + key,
    items: [{ saleItemId: returning.id, quantity: 1, condition: 'SELLABLE' }],
    refunds: [{ accountId: cop.id, unitsPerUsd: '4000', amountOriginal: '180000' }],
  };
  const correctionQuote = await create(api, '/returns/preview', correction, correctionPreview, 200);
  const returned = await create(
    api,
    '/returns',
    {
      operationId: randomUUID(),
      correction,
      quoteDigest: correctionQuote.quoteDigest,
    },
    correctionDetail,
  );
  expect(returned.originalSaleId).toBe(sale.id);
  const stocked = (await stock()).items.sort((first, second) => first.size - second.size);
  expect(stocked.map(({ size, physical, reserved }) => [size, physical, reserved])).toEqual([
    [38, 3, 0],
    [39, 4, 0],
    [40, 6, 0],
  ]);

  const category = await create(
    api,
    '/finance/categories',
    { name: 'Gasto QA ' + key },
    financeCategorySchema,
  );
  const entry = {
    kind: 'EXPENSE',
    categoryId: category.id,
    occurredAt,
    description: key,
    payment: { accountId: usd.id, amountOriginal: '12' },
  };
  const expense = await create(
    api,
    '/finance/entries/preview',
    entry,
    financeEntryPreviewSchema,
    200,
  );
  const expenseRecord = await create(
    api,
    '/finance/entries',
    {
      operationId: randomUUID(),
      entry,
      quoteDigest: expense.quoteDigest,
    },
    financeEntrySchema,
  );
  const actual = await read(api, '/finance/report', financeReportSchema, range);
  const change = (value?: string, base?: string) =>
    decimal(value ?? 0)
      .sub(base ?? 0)
      .toFixed(2);
  expect(actual.recognition.salesCount - initial.recognition.salesCount).toBe(2);
  expect(change(actual.recognition.netSalesUsd, initial.recognition.netSalesUsd)).toBe('95.00');
  expect(change(actual.recognition.cogsUsd, initial.recognition.cogsUsd)).toBe('41.00');
  expect(change(actual.recognition.grossProfitUsd, initial.recognition.grossProfitUsd)).toBe(
    '54.00',
  );
  expect(change(actual.recognition.netProfitUsd, initial.recognition.netProfitUsd)).toBe('42.00');
  expect(change(actual.cash.collectedUsd, initial.cash.collectedUsd)).toBe('140.00');
  expect(change(actual.cash.cashFlowUsd, initial.cash.cashFlowUsd)).toBe('73.00');
  for (const id of [draft.id, sale.id, layaway.id, returned.id, expenseRecord.id]) {
    const audit = await read(api, '/audit', pageSchema(auditRecord), { q: id });
    expect(audit.items.some((event) => event.entityId === id)).toBe(true);
  }

  await page.goto('/finanzas');
  const financeFilters = page.getByRole('form', { name: 'Filtros financieros' });
  await financeFilters.getByLabel('Período', { exact: true }).selectOption('RANGE');
  await financeFilters.getByLabel('Desde', { exact: true }).fill(dates.from);
  await financeFilters.getByLabel('Hasta', { exact: true }).fill(dates.to);
  const appliedFinance = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/v1/finance/report' && url.searchParams.get('period') === 'RANGE';
  });
  await financeFilters.getByRole('button', { name: 'Consultar', exact: true }).click();
  expect((await appliedFinance).ok()).toBe(true);
  const financeCards = page.locator('.finance-kpis');
  for (const [label, value] of [
    ['Ventas netas de la tienda', actual.recognition.netSalesUsd],
    ['Entradas de caja', actual.cash.cashInUsd],
    ['Egresos de caja', actual.cash.cashOutUsd],
    ['Cobros y anticipos', actual.cash.collectedUsd],
    ['Flujo de caja operativo', actual.cash.cashFlowUsd],
  ] as const) {
    await expect(financeCards.getByText(label, { exact: true }).locator('..')).toContainText(
      formatMoney(value, 'USD'),
    );
  }
  await page.goto('/finanzas/diario');
  await expect(page.getByRole('button', { name: 'Imprimir reporte' })).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('columnheader', { name: 'Saldo inicial' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Imprimir reporte' })).toBeHidden();
  await page.emulateMedia({ media: null });

  const dashboardFilter = { ...range, interval: 'DAY' };
  const dashboard = await read(api, '/analytics', analyticsResponseSchema, dashboardFilter);
  await page.goto('/dashboard?' + new URLSearchParams(dashboardFilter).toString());
  const indicators = page.getByRole('region', { name: 'Indicadores principales' });
  await expect(indicators.locator('.analytics-metric')).toHaveCount(7);
  const metricsById = new Map(
    dashboard.sections.flatMap(({ metrics }) =>
      metrics.map((metric) => [metric.id, metric] as const),
    ),
  );
  for (const id of [
    'net-sales',
    'collectedUsd',
    'sales-count',
    'average-ticket',
    'net-profit',
    'margin',
    'stock-available',
  ]) {
    const item = metricsById.get(id)!;
    const card = indicators.locator('.analytics-metric').filter({ hasText: item.label });
    const format = (value?: string | null) =>
      formatValue(value, item.format, dashboard.window.timezone);
    await expect(card.locator('dd').first()).toHaveText(format(item.value));
    if (item.previous !== undefined) {
      await expect(card.locator('.analytics-comparison > span').first()).toHaveText(
        'Anterior ' + format(item.previous),
      );
    }
  }
  await expect(indicators.locator('.analytics-metric').first()).toContainText('Subió');
  await expect(page.getByRole('link', { name: 'Ver reportes', exact: true })).toHaveAttribute(
    'href',
    /period=RANGE.*interval=DAY/,
  );
  const workspaceViewport = page.viewportSize()!;
  const productColumn = page
    .getByRole('table', { name: /Modelos por pares vendidos/ })
    .getByRole('columnheader', { name: 'Producto', exact: true });
  await page.setViewportSize({ width: 1440, height: 920 });
  await expect(productColumn).toHaveCSS('min-width', '144px');
  await page.screenshot({ path: testInfo.outputPath('dashboard-escritorio.png'), fullPage: true });
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(productColumn).toHaveCSS('min-width', '144px');
  await page.screenshot({ path: testInfo.outputPath('dashboard-movil.png'), fullPage: true });
  await page.setViewportSize(workspaceViewport);
  const dashboardFilters = page.getByRole('form', { name: 'Filtros' });
  const advanced = dashboardFilters.getByRole('button', { name: 'Filtros avanzados' });
  await advanced.press('Enter');
  await expect(advanced).toHaveAttribute('aria-expanded', 'true');
  await dashboardFilters.getByLabel('Talla', { exact: true }).selectOption({ label: '38' });
  const filteredDashboard = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/v1/analytics' && url.searchParams.get('size') === '38';
  });
  await dashboardFilters.getByRole('button', { name: 'Aplicar', exact: true }).click();
  expect((await filteredDashboard).ok()).toBe(true);
  const clearedDashboard = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === '/api/v1/analytics' &&
      url.searchParams.get('period') === 'TODAY' &&
      !url.searchParams.has('size')
    );
  });
  await dashboardFilters.getByRole('button', { name: 'Limpiar', exact: true }).click();
  expect((await clearedDashboard).ok()).toBe(true);
  await expect(dashboardFilters.getByLabel('Gráfico por')).toHaveValue('AUTO');

  const scoped = { ...range, section: 'SALES', modelId: currentVariant.modelId };
  const report = await read(api, '/analytics', analyticsResponseSchema, scoped);
  expect(report.sections[0]?.metrics.find(({ id }) => id === 'net-sales')?.value).toBe('95.00');
  await page.goto('/reportes?' + new URLSearchParams(scoped).toString());
  await expect(page.getByRole('heading', { name: 'Reportes', exact: true })).toBeVisible();
  await expect(page.getByText('95,00 USD', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Ayuda sobre el reporte de ventas' }).hover();
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toContainText('Abre Ver desglose');
  await tooltip.hover();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();
  const reportDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar CSV' }).click();
  const csv = await reportDownload;
  expect(csv.suggestedFilename()).toMatch(/^reporte-sales-.+\.csv$/);
  expect(await readFile(await csv.path(), 'utf8')).toContain('Ventas netas');
  for (const [format, prefix] of [
    ['XLSX', 'PK'],
    ['PDF', '%PDF-'],
  ] as const) {
    const reportFile = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar ' + format, exact: true }).click();
    const exported = await reportFile;
    expect(exported.suggestedFilename()).toMatch(
      new RegExp('^reporte-sales-.+\\.' + format.toLowerCase() + '$'),
    );
    expect((await readFile(await exported.path(), 'latin1')).startsWith(prefix)).toBe(true);
  }

  await page.goto('/catalogo');
  const catalogDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar PDF' }).click();
  const catalogPath = await (await catalogDownload).path();
  if (!catalogPath) throw new Error('Falta el archivo descargado.');
  const pdf = await readFile(catalogPath, 'latin1');
  expect(pdf.slice(0, 5)).toBe('%PDF-');
  expect(pdf).not.toMatch(/\/Subtype\s+\/Image\b/);

  const seller = await staff('SELLER');
  const sellerPage = await browser.newPage({ baseURL: 'http://localhost:4173' });
  try {
    await login(sellerPage, seller);
    const operations = sellerPage.getByRole('list', { name: 'Operaciones' });
    await expect(operations.getByRole('link', { name: 'Ventas' })).toBeVisible();
    await expect(operations.getByRole('link', { name: 'Compras' })).toHaveCount(0);
    const administration = sellerPage.getByRole('list', { name: 'Administración' });
    await expect(administration.getByRole('link', { name: 'Configuración' })).toBeVisible();
    await expect(administration.getByRole('link', { name: 'Usuarios y roles' })).toHaveCount(0);
    await expect(administration.getByRole('link', { name: 'Auditoría' })).toHaveCount(0);
    await sellerPage.goto('/inventario?' + new URLSearchParams({ q: model }));
    await expect(
      sellerPage
        .getByRole('region', { name: 'Existencias por talla' })
        .getByText(model, { exact: true })
        .first(),
    ).toBeVisible();
    await expect(sellerPage.getByRole('link', { name: 'Agregar existencia' })).toHaveCount(0);
    await expect(sellerPage.getByText('Costo FIFO', { exact: false })).toHaveCount(0);
    await sellerPage.goto('/inventario/variantes?nuevo=1');
    await expect(sellerPage.getByRole('heading', { name: 'Tallas', exact: true })).toBeVisible();
    await expect(
      sellerPage.getByRole('dialog', { name: 'Preparar talla de catálogo' }),
    ).toHaveCount(0);
    await sellerPage.goto('/usuarios/roles');
    await expect(sellerPage).toHaveURL(/\/sin-acceso$/);
    const own = await read(sellerPage.request, '/analytics', analyticsResponseSchema, scoped);
    expect(own.sections[0]?.metrics.find(({ id }) => id === 'net-sales')?.value).toBe('0.00');
    expect(own.sections[0]?.metrics.some(({ id }) => ['cogs', 'gross-profit'].includes(id))).toBe(
      false,
    );
    expect((await sellerPage.request.get('/api/v1/sales/' + sale.id)).status()).toBe(404);
    expect(
      (
        await post(sellerPage.request, '/rates', {
          currencyCode: 'COP',
          unitsPerUsd: '1',
          effectiveAt: occurredAt,
        })
      ).status(),
    ).toBe(403);
    const catalog = await read(sellerPage.request, '/catalog/preview', catalogPreviewSchema, {
      modelId: currentVariant.modelId,
      currencyCode: 'COP',
      unitsPerUsd: '4000',
    });
    expect(catalog.items.map(({ priceLocal }) => priceLocal)).toEqual([
      '180000',
      '200000',
      '220000',
    ]);
    expect(
      catalog.items.every((item) => item.sizes.every((size) => size.available === undefined)),
    ).toBe(true);
  } finally {
    await sellerPage.context().close();
  }
  expect(runtimeErrors).toEqual([]);
});
