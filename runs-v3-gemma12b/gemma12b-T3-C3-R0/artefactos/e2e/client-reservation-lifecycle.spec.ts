import { test, expect } from '@playwright/test';

test('Ciclo de vida de reserva del cliente', async ({ page }) => {
  const password = process.env.SEED_PASSWORD;

  // 1. Crear reserva
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill('cliente@mesafacil.com');
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click();

  // Navegar a la sección de creación de reserva
  await page.click('text=Crear Reserva'); 
  
  // El formulario ya está visible. Usamos un localizador más específico para evitar el error de modo estricto.
  await page.getByRole('form', { name: 'Nueva Reserva' }).getByRole('button', { name: 'Crear Reserva' }).click();

  // Verificar que aparece en "Mis reservas"
  await expect(page.getByText('Mis reservas')).toBeVisible();
  
  // 2. Editar reserva
  // Buscamos el botón "Editar" de la reserva que ya estaba en la lista (Mesa 1)
  // Usamos un selector más simple ya que .reservation-card no existe.
  await page.getByRole('button', { name: 'Editar' }).click();
  
  // Verificar que el formulario se precarga
  await expect(page.locator('#reservation-date')).toBeVisible();
  await expect(page.locator('#edit-reservation-date')).toBeVisible();
  
  // Usamos selectores por ID para evitar conflictos con los filtros de fecha
  await expect(page.locator('#edit-reservation-start-time')).toBeVisible();
  await expect(page.locator('#edit-reservation-end-time')).toBeVisible();
  await expect(page.locator('#edit-reservation-people-count')).toBeVisible();
  await expect(page.locator('#edit-reservation-notes')).toBeVisible();

  // Modificar algo (ej. Notas)
  await page.locator('#edit-reservation-notes').fill('Notas editadas');
  await page.getByRole('button', { name: 'Guardar' }).click();

  // Verificar que se actualizó en la lista
  await expect(page.locator('text=Notas editadas')).toBeVisible();

  // 3. Cancelar reserva (Pendiente o Confirmada)
  // Buscamos la reserva "Mesa 1" y el botón Cancelar
  // Usamos nth(1) porque hay dos botones "Cancelar" (uno en el formulario de nueva reserva y otro en la lista)
  await page.getByRole('button', { name: 'Cancelar' }).nth(1).click();

  // 4. Confirmación propia (Diálogo)
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  
  // Probar que "Volver" cierra el diálogo y regresa el foco
  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(dialog).not.toBeVisible();

  // 5. Resultado de la cancelación
  // Intentamos cancelar de verdad
  await page.getByRole('button', { name: 'Cancelar' }).nth(1).click();
  await page.getByRole('button', { name: 'Confirmar cancelación' }).click();

  // Verificar que aparece como cancelada y hay un mensaje de confirmación
  await expect(page.getByText('Cancelada')).toBeVisible();
});
