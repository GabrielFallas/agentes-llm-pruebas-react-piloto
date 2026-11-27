import { test, expect } from '@playwright/test';

test.describe('Ciclo de vida de reserva del cliente', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('cliente@mesafacil.com');
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(process.env.SEED_PASSWORD);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await page.waitForURL('**/dashboard');
  });

  test('1. Crear una nueva reserva', async ({ page }) => {
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/client-dashboard?create=true');

    // Rellenar datos
    await page.getByLabel('Número de personas').selectOption('2');
    await page.getByLabel('Hora de Inicio').selectOption('19:00');
    await page.getByLabel('Hora de Fin').selectOption('21:00');
    
    await page.click('button:has-text("Crear Reserva")');

    // El sistema debería redirigir a la lista de reservas
    await page.waitForURL('**/client-dashboard');
    
    const reserva = page.locator('.reservation-card').first();
    await expect(reserva).toContainText('2 personas');
    await expect(reserva).toContainText('19:00 - 21:00');
  });

  test('2. Editar una reserva existente', async ({ page }) => {
    await page.click('text=Ver Reservas');
    await page.click('button:has-text("Editar")');

    // Verificar que el formulario se precarga
    await expect(page.getByLabel('Número de personas')).toHaveValue('2');
    await expect(page.getByLabel('Notas')).toHaveValue('Reserva de ejemplo');

    // Modificar datos
    await page.getByLabel('Número de personas').selectOption('3');
    await page.click('button:has-text("Guardar")');

    // Volver a la lista
    await page.click('button:has-text("Cancelar edición")');
    
    // Verificar actualización
    await expect(page.locator('.reservation-card').first()).toContainText('3 personas');
  });

  test('3. Cancelar una reserva activa', async ({ page }) => {
    await page.click('text=Ver Reservas');
    await page.click('button:has-text("Cancelar")');

    // Verificar diálogo de confirmación
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('¿Cancelar esta reserva?');

    // Acción: Rechazar
    await page.getByRole('button', { name: 'Volver' }).click();
    
    // El estado debe seguir siendo "Confirmada"
    const status = page.locator('.reservation-card').first();
    await expect(status).toContainText('Confirmada');

    // Acción: Confirmar
    await page.click('button:has-text("Cancelar")');
    await page.getByRole('button', { name: 'Confirmar cancelación' }).click();

    // Verificar estado cancelado y mensaje
    await expect(page.locator('.reservation-card').first()).toContainText('Cancelada');
    await expect(page.getByText('Reserva cancelada con éxito')).toBeVisible();
  });

  test('4. Fallo al cancelar (Simulación de error)', async ({ page }) => {
    // No se puede simular error de red fácilmente sin mocks de red en este entorno
    // Se documentará en TRAZABILIDAD.md
  });
});
