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

    // Rellenar formulario
    await page.getByLabel('Número de personas').selectOption('2');
    await page.getByLabel('Hora de Inicio').selectOption('19:00');
    await page.getByLabel('Hora de Fin').selectOption('21:00');
    await page.getByLabel('Notas Adicionales').fill('Reserva de prueba');

    // Usar el botón dentro del formulario para evitar ambigüedad
    await page.getByRole('form', { name: 'Nueva Reserva' }).getByRole('button', { name: 'Crear Reserva' }).click();

    // Esperar a que el elemento aparezca en lugar de waitForURL (SPA)
    const reserva = page.locator('text=Reserva de prueba');
    await expect(reserva).toBeVisible({ timeout: 10000 });
  });

  test('2. Editar una reserva existente', async ({ page }) => {
    // Primero creamos una para asegurar que existe
    await page.click('text=Crear Reserva');
    await page.getByLabel('Número de personas').selectOption('3');
    await page.getByLabel('Hora de Inicio').selectOption('18:00');
    await page.getByLabel('Hora de Fin').selectOption('20:00');
    await page.getByLabel('Notas Adicionales').fill('Reserva a editar');
    await page.getByRole('form', { name: 'Nueva Reserva' }).getByRole('button', { name: 'Crear Reserva' }).click();
    
    // Esperar a que la reserva aparezca en la lista
    const reserva = page.locator('text=Reserva a editar');
    await expect(reserva).toBeVisible({ timeout: 10000 });

    // Localizar el botón editar de la reserva recién creada
    const editarBtn = page.locator('button', { name: 'Editar' }).first();
    await editarBtn.click();

    // Verificar que el formulario se precarga
    await expect(page.getByLabel('Notas Adicionales')).toHaveValue('Reserva a editar');

    // Modificar
    await page.getByLabel('Número de personas').selectOption('4');
    await page.getByLabel('Notas Adicionales').fill('Reserva editada');
    await page.getByRole('button', { name: 'Guardar' }).click();

    // Verificar actualización
    await expect(page.locator('text=Reserva editada')).toBeVisible();
  });

  test('3. Cancelar una reserva activa', async ({ page }) => {
    // Crear una reserva pendiente
    await page.click('text=Crear Reserva');
    await page.getByLabel('Número de personas').selectOption('2');
    await page.getByLabel('Hora de Inicio').selectOption('20:00');
    await page.getByLabel('Hora de Fin').selectOption('21:00');
    await page.getByLabel('Notas Adicionales').fill('Reserva a cancelar');
    await page.getByRole('form', { name: 'Nueva Reserva' }).getByRole('button', { name: 'Crear Reserva' }).click();
    
    // Esperar a que la reserva aparezca en la lista
    const reserva = page.locator('text=Reserva a cancelar');
    await expect(reserva).toBeVisible({ timeout: 10000 });

    // Click en cancelar
    await page.locator('button', { name: 'Cancelar' }).first().click();

    // Diálogo de confirmación (MF-038)
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar cancelación' }).click();

    // Verificar éxito (MF-038)
    await expect(page.locator('text=Reserva de Mesa 1 cancelada exitosamente')).toBeVisible();
    await expect(page.locator('text=Cancelada')).toContainText('Reserva a cancelar');
  });

  test('4. Rechazar cancelación', async ({ page }) => {
    await page.click('text=Crear Reserva');
    await page.getByLabel('Número de personas').selectOption('2');
    await page.getByLabel('Hora de Inicio').selectOption('20:00');
    await page.getByLabel('Hora de Fin').selectOption('21:00');
    await page.getByLabel('Notas Adicionales').fill('No cancelar');
    await page.getByRole('form', { name: 'Nueva Reserva' }).getByRole('button', { name: 'Crear Reserva' }).click();
    
    // Esperar a que la reserva aparezca en la lista
    const reserva = page.locator('text=No cancelar');
    await expect(reserva).toBeVisible({ timeout: 10000 });

    await page.locator('button', { name: 'Cancelar' }).first().click();
    await page.getByRole('button', { name: 'Volver' }).click();

    // Verificar que sigue activa
    await expect(page.locator('text=No cancelar')).toBeVisible();
  });
});
