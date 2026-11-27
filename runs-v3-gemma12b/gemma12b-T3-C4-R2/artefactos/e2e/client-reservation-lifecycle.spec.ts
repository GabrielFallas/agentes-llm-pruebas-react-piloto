import { test, expect } from '@playwright/test';

test.describe('Ciclo de vida de reserva del cliente', () => {
  const password = process.env.SEED_PASSWORD;

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('cliente@mesafacil.com');
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await page.waitForURL('**/dashboard');
  });

  test('Crear una nueva reserva', async ({ page }) => {
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/client-dashboard?create=true');

    // Rellenar formulario
    await page.getByLabel('Número de personas').selectOption('3');
    await page.getByLabel('Hora de Inicio').selectOption('19:00');
    await page.getByLabel('Hora de Fin').selectOption('21:00');
    
    // Usar el selector de notas basado en el placeholder observado en el snapshot
    await page.locator('input[placeholder="Especificaciones especiales, alergias, etc."]').fill('Reserva de prueba');

    await page.click('button:has-text("Crear Reserva")');

    // Verificar que aparece en "Mis Reservas"
    await page.click('text=Ver Reservas');
    await page.waitForURL('**/client-dashboard');
    
    const reserva = page.locator('div[role="listitem"]:has-text("Reserva de prueba")');
    await expect(reserva).toBeVisible();
  });

  test('Editar una reserva existente', async ({ page }) => {
    await page.click('text=Ver Reservas');
    await page.waitForURL('**/client-dashboard');

    // Buscar la reserva de ejemplo y editarla
    const reserva = page.locator('div[role="listitem"]:has-text("Reserva de ejemplo")');
    await reserva.click('button:has-text("Editar")');

    // Verificar que el formulario se precarga
    await expect(page.locator('input[placeholder=" Especificaciones especiales, alergias, etc."]')).toHaveValue('Reserva de ejemplo');

    // Modificar y guardar
    await page.locator('input[placeholder=" Especificaciones especiales, alergias, etc."]').fill('Reserva editada');
    await page.click('button:has-text("Guardar")');

    // Verificar actualización
    await expect(reserva).toContainText('Reserva editada');
  });

  test('Cancelar una reserva pendiente o confirmada', async ({ page }) => {
    await page.click('text=Ver Reservas');
    await page.waitForURL('**/client-dashboard');

    // Usar la reserva de ejemplo (que está confirmada en el seed)
    const reserva = page.locator('div[role="listitem"]:has-text("Reserva de ejemplo")');
    await reserva.click('button:has-text("Cancelar")');

    // El diálogo de confirmación debe aparecer
    const dialog = page.getByRole('dialog', { name: '¿Cancelar esta reserva?' });
    await expect(dialog).toBeVisible();

    // Rechazar la cancelación
    await dialog.getByRole('button', { name: 'Volver' }).click();
    
    // Verificar que sigue como confirmada
    await expect(reserva).toContainText('Confirmada');

    // Confirmar la cancelación
    await reserva.click('button:has-text("Cancelar")');
    await dialog.getByRole('button', { name: 'Confirmar cancelación' }).click();

    // Verificar estado cancelado y mensaje de éxito
    await expect(reserva).toContainText('Cancelada');
    await expect(page.getByText(/cancelada con éxito/i)).toBeVisible();
  });

  test('Fallos al cancelar (Simulación de error)', async ({ page }) => {
    await page.click('text=Ver Reservas');
    await page.waitForURL('**/client-dashboard');

    const reserva = page.locator('div[role="listitem"]:has-text("Reserva de ejemplo")');
    
    // Interceptar la petición PUT a /api/reservas/:id
    await page.route('**/api/reservas/*', route => {
      if (route.request().method() === 'PUT' && route.request().url().includes('status=CANCELADA')) {
        route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Internal Server Error' })
        });
      }
      route.continue();
    });

    await reserva.click('button:has-text("Cancelar")');
    await page.getByRole('button', { name: 'Confirmar cancelación' }).click();

    // Verificar mensaje de error en español
    await expect(page.getByText(/error al cancelar/i)).toBeVisible();
    // Verificar que no cambió a cancelada
    await expect(reserva).toContainText('Confirmada');
  });
});
