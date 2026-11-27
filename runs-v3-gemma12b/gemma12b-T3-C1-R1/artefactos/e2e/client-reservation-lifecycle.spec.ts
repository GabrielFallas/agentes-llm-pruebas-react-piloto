import { test, expect } from '@playwright/test';

test.describe('Ciclo de vida de reserva del cliente', () => {
  const password = process.env.SEED_PASSWORD;

  test('Crear, editar y cancelar una reserva', async ({ page }) => {
    // 1. Login
    await page.goto('/login');
    await page.fill('input[name="email"]', 'cliente@mesafacil.com');
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');
    
    // El login redirige a /dashboard, no a /client-dashboard
    await expect(page).toHaveURL(/\/dashboard/);

    // 2. Crear reserva
    // El botón "Nueva reserva" está en el dashboard
    await page.click('button:has-text("Nueva reserva")');
    
    // El formulario de creación está en la misma página con un flag 'create'
    await page.fill('input[name="date"]', new Date().toISOString().split('T')[0]);
    await page.selectOption('select[name="startTime"]', '19:00');
    await page.selectOption('select[name="endTime"]', '21:00');
    await page.selectOption('select[name="tableId"]', 'Mesa 1');
    await page.fill('input[name="peopleCount"]', '4');
    await page.click('button:has-text("Crear reserva")');

    await expect(page.locator('text=Reserva creada con éxito')).toBeVisible();
    await page.click('button:has-text("Volver al panel")');

    // Verificar que aparece en "Mis reservas"
    // Usamos un selector más robusto para la fila de la reserva
    const reservationRow = page.locator('tr', { hasText: 'Mesa 1' });
    await expect(reservationRow).toBeVisible();
    await expect(reservationRow).toContainText('19:00');

    // 3. Editar reserva
    await reservationRow.locator('button:has-text("Editar")').click();

    // Verificar que el formulario se precarga
    await expect(page.locator('input[name="date"]')).toHaveValue(new Date().toISOString().split('T')[0]);
    await expect(page.locator('select[name="startTime"]')).toHaveValue('19:00');
    await expect(page.locator('select[name="endTime"]')).toHaveValue('21:00');
    await expect(page.locator('select[name="tableId"]')).toHaveValue('Mesa 1');
    await expect(page.locator('input[name="peopleCount"]')).toHaveValue('4');

    // Modificar datos
    await page.fill('input[name="peopleCount"]', '6');
    await page.click('button:has-text("Guardar cambios")');

    await expect(page.locator('text=Cambios guardados con éxito')).toBeVisible();
    await page.click('button:has-text("Volver al panel")');

    // Verificar que se actualizó en la lista
    // El texto "6" debe estar en la fila de "Mesa 1"
    await expect(reservationRow).toContainText('6');

    // 4. Cancelar reserva
    await reservationRow.locator('button:has-text("Cancelar")').click();

    // Verificar diálogo de confirmación (MF-038)
    const dialog = page.locator('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'dialog');
    await expect(dialog).toContainText('¿Estás seguro de que quieres cancelar esta reserva?');

    // Probar rechazar diálogo
    await page.click('button:has-text("Volver")');
    await expect(dialog).not.toBeVisible();

    // Probar confirmar diálogo
    await page.click('button:has-text("Confirmar")');
    await expect(dialog).not.toBeVisible();

    // Verificar resultado de cancelación (MF-038, MF-039)
    await expect(page.locator('text=Reserva cancelada con éxito')).toBeVisible();
    await page.click('button:has-text("Volver al panel")');

    // Verificar que aparece como cancelada
    // El estado "Cancelada" debe aparecer en la fila
    await expect(reservationRow).toContainText('Cancelada');
  });

  test('Mostrar error de red al cancelar', async ({ page }) => {
    // Login
    await page.goto('/login');
    await page.fill('input[name="email"]', 'cliente@mesafacil.com');
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/);

    // Crear una reserva primero para tener algo que cancelar
    await page.click('button:has-text("Nueva reserva")');
    await page.fill('input[name="date"]', new Date().toISOString().split('T')[0]);
    await page.selectOption('select[name="startTime"]', '19:00');
    await page.selectOption('select[name="endTime"]', '21:00');
    await page.selectOption('select[name="tableId"]', 'Mesa 1');
    await page.fill('input[name="peopleCount"]', '4');
    await page.click('button:has-text("Crear reserva")');
    await page.click('button:has-text("Volver al panel")');

    // Simular falla de red al cancelar
    // La URL de cancelación suele ser /reservations/{id}/cancel o similar
    // Interceptamos cualquier petición a /reservations/
    await page.route('**/reservations/**', (route) => {
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Error interno del servidor' }),
      });
    });

    const reservationRow = page.locator('tr', { hasText: 'Mesa 1' });
    await reservationRow.locator('button:has-text("Cancelar")').click();

    // El diálogo debería aparecer
    const dialog = page.locator('dialog');
    await expect(dialog).toBeVisible();
    
    // Confirmar en el diálogo
    await page.click('button:has-text("Confirmar")');

    // Verificar mensaje de error en español (MF-127)
    // El mensaje en el código es "Error al cancelar la reserva. Por favor, inténtalo de nuevo."
    await expect(page.locator('text=Error al cancelar la reserva. Por favor, inténtalo de nuevo.')).toBeVisible();
    
    // Verificar que la reserva NO aparece como cancelada
    await page.click('button:has-text("Volver")');
    await expect(reservationRow).not.toContainText('Cancelada');
  });
});
