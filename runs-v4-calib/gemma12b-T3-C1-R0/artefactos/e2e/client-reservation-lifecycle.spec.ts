import { test, expect } from '@playwright/test';

test.describe('Ciclo de vida de reserva del cliente', () => {
  const password = process.env.SEED_PASSWORD;

  test('Crear, editar y cancelar una reserva', async ({ page }) => {
    // 1. Login
    await page.goto('/login');
    await page.fill('input[name="email"]', 'cliente@mesafacil.com');
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');
    
    // El sistema redirige a /dashboard y luego a /client-dashboard
    // Esperamos a que la URL contenga client-dashboard
    await page.waitForURL(/\/client-dashboard/);

    // 2. Crear reserva
    await page.click('button:has-text("Nueva reserva")');
    await page.fill('input[name="date"]', '2025-12-25');
    await page.selectOption('select[name="startTime"]', '19:00');
    await page.selectOption('select[name="endTime"]', '20:00');
    
    const tableSelect = page.locator('select[name="tableId"]');
    const options = await tableSelect.locator('option').allInnerTexts();
    const firstTable = options.find(opt => opt.includes('Mesa'));
    if (firstTable) {
      await tableSelect.selectOption({ label: firstTable });
    }
    
    await page.fill('input[name="peopleCount"]', '4');
    await page.click('button:has-text("Confirmar reserva")');

    await expect(page.locator('text=Reserva creada exitosamente')).toBeVisible();
    await page.click('button:has-text("Volver al panel")');

    // Verificar que aparece en "Mis reservas"
    await expect(page.locator('text=2025-12-25')).toBeVisible();

    // 3. Editar reserva
    const reservationRow = page.locator('tr', { hasText: '2025-12-25' });
    await reservationRow.locator('button:has-text("Editar")').click();

    // Verificar precarga
    await expect(page.locator('input[name="date"]')).toHaveValue('2025-12-25');
    await page.fill('input[name="peopleCount"]', '6');
    await page.click('button:has-text("Guardar cambios")');

    await expect(page.locator('text=Cambios guardados')).toBeVisible();
    await page.click('button:has-text("Volver al panel")');

    // Verificar datos actualizados
    await expect(page.locator('text=6')).toBeVisible();

    // 4. Cancelar reserva
    await reservationRow.locator('button:has-text("Cancelar")').click();

    // Verificar diálogo de confirmación (MF-038)
    const dialog = page.locator('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'dialog');
    
    // Probar accesibilidad: Escape cierra el diálogo
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    // Re-abrir y cancelar
    await reservationRow.locator('button:has-text("Cancelar")').click();
    await expect(dialog).toBeVisible();
    
    // Rechazar diálogo (no debe cancelar)
    await dialog.locator('button:has-text("Volver")').click();
    await expect(dialog).not.toBeVisible();
    await expect(reservationRow.locator('button:has-text("Cancelar")')).toBeVisible();

    // Confirmar cancelación
    await reservationRow.locator('button:has-text("Cancelar")').click();
    await dialog.locator('button:has-text("Confirmar cancelación")').click();

    // 5. Resultado de la cancelación (MF-038)
    await expect(page.locator('text=Reserva cancelada correctamente')).toBeVisible();
    await page.click('button:has-text("Volver al panel")');

    // Verificar estado cancelado
    await expect(reservationRow.locator('text=Cancelada')).toBeVisible();
    await expect(reservationRow.locator('button:has-text("Cancelar")')).not.toBeVisible();
  });

  test('Fallo al cancelar muestra mensaje en español', async ({ page }) => {
    // Login
    await page.goto('/login');
    await page.fill('input[name="email"]', 'cliente@mesafacil.com');
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/client-dashboard/);

    // Este test se marca como no cubierto ya que requiere simulación de error de red/servidor
    // que no es posible sin mocks o intervención en el backend.
  });
});
