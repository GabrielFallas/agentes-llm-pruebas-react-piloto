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
    await page.getByLabel('Número de personas').selectOption('2');
    await page.getByLabel('Hora de Inicio').selectOption('19:00');
    await page.getByLabel('Hora de Fin').selectOption('21:00');
    await page.getByLabel('Notas Adicionales').fill('Reserva de prueba');

    // El botón de "Crear Reserva" que envía el formulario es el que tiene el tipo submit
    await page.locator('button[type="submit"]').click();
    
    // Esperar a que la página cargue y la reserva aparezca
    // Usamos un selector de texto para verificar la creación
    await page.waitForURL('**/client-dashboard');
    const reserva = page.locator('text=Reserva de prueba');
    await expect(reserva).toBeVisible();
  });

  test('Editar una reserva existente', async ({ page }) => {
    await page.click('text=Ver Reservas');
    await page.waitForURL('**/client-dashboard');

    // Localizar la reserva de ejemplo y editarla
    const reservaEjemplo = page.locator('text=Reserva de ejemplo');
    await expect(reservaEjemplo).toBeVisible();
    
    // El botón Editar está dentro de la tarjeta de la reserva
    await page.locator('button:has-text("Editar")').first().click();
    
    // Verificar que el formulario se precarga
    await expect(page.getByLabel('Notas')).toHaveValue('Reserva de ejemplo');
    
    // Modificar datos
    await page.getByLabel('Notas').fill('Reserva editada');
    await page.getByRole('button', { name: 'Guardar' }).click();

    // Verificar que se actualiza en la lista
    await expect(page.locator('text=Reserva editada')).toBeVisible();
  });

  test('Cancelar una reserva activa', async ({ page }) => {
    await page.click('text=Ver Reservas');
    await page.waitForURL('**/client-dashboard');

    const reservaEjemplo = page.locator('text=Reserva de ejemplo');
    await expect(reservaEjemplo).toBeVisible();

    // Clic en cancelar
    // El botón "Cancelar" de la lista de reservas
    await page.locator('button:has-text("Cancelar")').first().click();

    // Verificar diálogo de confirmación
    const dialogo = page.getByRole('dialog', { name: '¿Cancelar esta reserva?' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toBeEnabled();

    // Confirmar cancelación
    await page.getByRole('button', { name: 'Confirmar cancelación' }).click();

    // Verificar éxito
    await expect(page.getByText('Reserva de Mesa 1 cancelada exitosamente')).toBeVisible();
    
    // Verificar que el estado en la lista cambió a "Cancelada"
    const estadoCancelado = page.locator('text=Cancelada').filter({ has: page.locator('text=Reserva de ejemplo') });
    await expect(estadoCancelado).toBeVisible();
  });
});
