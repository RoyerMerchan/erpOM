import { expect, test } from '@playwright/test';
import { login, staff } from './support';

test('la barra lateral compacta conserva el módulo activo y permite navegar con el teclado', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, await staff('ADMIN'));
  const sidebar = page.locator('#workspace-sidebar');
  const breadcrumbs = page.getByRole('navigation', { name: 'Ubicación' });
  const summary = sidebar.getByRole('link', { name: 'Resumen' });
  const sales = sidebar.getByRole('link', { name: 'Ventas' });
  const collapse = page.getByRole('button', { name: 'Colapsar barra lateral' });
  const expand = page.getByRole('button', { name: 'Expandir barra lateral' });

  await expect(sidebar).toHaveCSS('width', '236px');
  await expect(page.getByRole('banner')).toHaveCSS('height', '58px');
  await expect(page.getByRole('main')).toHaveCSS('padding-left', '26px');
  await expect(summary).toHaveAttribute('aria-current', 'page');
  await expect(summary).toHaveCSS('height', '38px');
  await expect(sales.locator('.pi')).toHaveCSS('font-size', '18px');
  await expect(breadcrumbs).toHaveText('Resumen');
  for (const group of ['General', 'Operaciones', 'Contactos', 'Administración']) {
    await expect(sidebar.getByRole('list', { name: group, exact: true })).toBeVisible();
  }
  await expect(page.getByText('Ventas netas', { exact: true }).first()).toBeVisible({
    timeout: 12_000,
  });
  const dashboardCards = page
    .getByRole('region', { name: 'Indicadores principales' })
    .locator('.analytics-metrics');
  for (const [width, columns] of [
    [1440, 5],
    [1280, 4],
    [1024, 3],
    [768, 2],
    [360, 2],
    [320, 1],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    const activeColumns = await dashboardCards.evaluate(
      (grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length,
    );
    expect(activeColumns, `Columnas de indicadores a ${width} px`).toBe(columns);
    expect(
      await page.locator('html').evaluate((root) => root.scrollWidth - root.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: testInfo.outputPath('navegacion-expandida.png') });

  await collapse.press('Enter');
  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  await expect(sidebar).toHaveCSS('width', '68px');
  await expect(sidebar.locator('.brand-wordmark')).toHaveCSS('clip-path', 'inset(50%)');
  await sales.hover();
  await expect(page.getByRole('tooltip')).toHaveText('Ventas');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toBeHidden();
  await sales.press('Tab');
  await expect(page.getByRole('tooltip')).toHaveText('Apartados');
  await page.screenshot({ path: testInfo.outputPath('navegacion-colapsada.png') });

  await sales.press('Enter');
  await expect(page).toHaveURL(/\/ventas\/pos$/);
  await expect(sidebar).toHaveCSS('width', '68px');
  await expect(breadcrumbs).toHaveText(/Ventas\s*Punto de venta/);
  await page
    .getByRole('navigation', { name: 'Secciones del módulo' })
    .getByText('Historial')
    .click();
  await expect(sales).toHaveClass(/navigation-active/);
  await expect(breadcrumbs.getByRole('link', { name: 'Ventas' })).toHaveAttribute(
    'href',
    '/ventas/pos',
  );
  await expect(breadcrumbs.locator('[aria-current="page"]')).toHaveText('Historial');
  await expand.click();
  await expect(sidebar).toHaveCSS('width', '236px');
  await page.setViewportSize({ width: 1440, height: 650 });
  await sidebar.getByRole('link', { name: 'Auditoría' }).scrollIntoViewIfNeeded();
  await expect(sidebar.getByRole('button', { name: 'Cerrar sesión' })).toBeInViewport();

  const profile = page.getByRole('button', { name: /^Perfil de / });
  await profile.press('Enter');
  const profileMenu = page.getByRole('menu', { name: 'Menú de perfil' });
  await expect(profileMenu).toBeVisible();
  await expect(profile).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/cuenta$/);
  await expect(breadcrumbs).toHaveText('Mi cuenta');
  await profile.click();
  await profileMenu.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
