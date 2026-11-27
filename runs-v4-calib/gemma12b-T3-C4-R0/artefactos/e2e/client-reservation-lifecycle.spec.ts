import { test, expect } from '@playwright/test';

test.describe('Ciclo de vida de reserva del cliente', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('cliente@mesafacil.com');
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(process.env.SEED_PASSWORD);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await page.waitForURL('**/dashboard');
  });

  test('Crear una nueva reserva', async ({ page }) => {
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/client-dashboard?create=true');

    // Esperar a que el formulario esté listo
    await page.waitForSelector('select[name="fecha"]');

    // Seleccionar fecha y hora
    await page.selectOption('select[name="fecha"]', '2026-12-01');
    await page.selectOption('select[name="horaInicio"]', '19:00');
    await page.selectOption('select[name="horaFin"]', '21:00');
    await page.selectOption('select[name="peopleCount"]', '2 personas');
    
    // Seleccionar Mesa 1
    await page.click('text=Mesa 1');
    
    // Usar el selector específico para evitar ambigüedad
    await page.click('button:has-text("Crear Reserva")');
    await page.waitForURL('**/client-dashboard');

    // Verificar que aparece en "Mis Reservas"
    const reservaItem = page.locator('text=Mesa 1');
    await expect(reservaItem).toBeVisible();
  });

  test('Editar una reserva existente', async ({ page }) => {
    await page.click('text=Ver Reservas');
    await page.waitForURL('**/client-dashboard');

    // Encontrar la reserva y botón Editar
    const reserva = page.locator('text=Mesa 1');
    await reserva.click();
    
    await page.click('button:has-text("Editar")');
    
    // Cambiar las notas
    const notasInput = page.locator('textarea[name="notes"]');
    await notasInput.fill('Notas editadas');
    
    await page.click('button:has-text("Guardar")');
    await page.waitForURL('**/client-dashboard');

    // Verificar que se guardó
    await expect(page.locator('text=Notas editadas')).toBeVisible();
  });

  test('Cancelar una reserva activa', async ({ page }) => {
    await page.click('text=Ver Reservas');
    await page.waitForURL('**/client-dashboard');

    // Encontrar reserva y botón Cancelar
    const reserva = page.locator('text=Mesa 1');
    await reserva.click();
    
    await page.click('button:has-text("Cancelar")');
    
    // Diálogo de confirmación (no nativo)
    const dialog = page.getByRole('dialog', { name: '¿Cancelar esta reserva?' });
    await expect(dialog).toBeVisible();
    
    await page.click('button:has-text("Confirmar cancelación")');
    
    // Verificar mensaje de éxito y estado
    await expect(page.locator('text=Reserva de Mesa 1 cancelada exitosamente')).toBeVisible();
    await expect(page.locator('text=Cancelada')).toBeVisible();
  });
});
