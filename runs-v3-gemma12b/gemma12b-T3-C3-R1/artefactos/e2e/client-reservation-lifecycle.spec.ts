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

    // Llenar formulario
    await page.getByLabel('Número de personas').selectOption('3 personas');
    await page.getByLabel('Hora de Inicio').selectOption('19:00');
    await page.getByLabel('Hora de Fin').selectOption('21:00');
    
    // Esperar a que las mesas carguen
    const mesaSelector = 'div[role="button"]:has-text("Mesa")';
    await page.waitForSelector(mesaSelector);
    await page.click(mesaSelector);

    await page.getByLabel('Notas Adicionales').fill('Reserva para aniversario');
    await page.getByRole('button', { name: 'Crear Reserva' }).click();

    // Verificar que aparece en "Mis reservas"
    await page.waitForURL('**/client-dashboard');
    const reservaCard = page.locator('.reservation-card', { hasText: 'Reserva para aniversario' });
    await expect(reservaCard).toBeVisible();
  });

  test('Editar una reserva existente', async ({ page }) => {
    await page.click('text=Ver Reservas');
    await page.waitForURL('**/client-dashboard');

    // Localizar la reserva de ejemplo y editarla
    const reservaEjemplo = page.locator('.reservation-card', { hasText: 'Reserva de ejemplo' });
    await reservaEjemplo.getByRole('button', { name: 'Editar' }).click();

    // Verificar que se precarga
    await expect(page.getByLabel('Notas')).toHaveValue('Reserva de ejemplo');

    // Modificar
    await page.getByLabel('Notas').fill('Reserva de ejemplo modificada');
    await page.getByRole('button', { name: 'Guardar' }).click();

    // Verificar actualización
    await expect(reservaEjemplo).toContainText('Reserva de ejemplo modificada');
  });

  test('Cancelar una reserva activa (Confirmada/Pendiente)', async ({ page }) => {
    await page.click('text=Ver Reservas');
    await page.waitForURL('**/client-dashboard');

    const reservaEjemplo = page.locator('.reservation-card', { hasText: 'Reserva de ejemplo' });
    await reservaEjemplo.getByRole('button', { name: 'Cancelar' }).click();

    // Diálogo de confirmación
    const dialogo = page.getByRole('dialog');
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toContainText('Mesa 1');

    // Probar rechazar (Volver)
    await page.getByRole('button', { name: 'Volver' }).click();
    await expect(reservaEjemplo).toContainText('Confirmada');

    // Probar confirmar
    await reservaEjemplo.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: 'Confirmar cancelación' }).click();

    // Verificar éxito
    await expect(page.getByText('Reserva cancelada con éxito')).toBeVisible();
    await expect(reservaEjemplo).toContainText('Cancelada');
  });
});
