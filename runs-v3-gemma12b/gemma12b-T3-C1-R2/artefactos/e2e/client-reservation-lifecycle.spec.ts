import { test, expect } from '@playwright/test';

test.describe('Ciclo de vida de reserva del cliente', () => {
  const clienteEmail = 'cliente@mesafacil.com';
  const password = process.env.SEED_PASSWORD;

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.fill('#email', clienteEmail);
    await page.fill('#password', password);
    await page.click('button[type="submit"]');
    
    // Wait for login and redirect to dashboard
    await page.waitForURL('**/dashboard');
    
    // From dashboard, go to client-dashboard
    await page.click('text=Ver Reservas');
    await page.waitForURL('**/client-dashboard');
  });

  test('1. Crear una reserva', async ({ page }) => {
    // The URL is /client-dashboard?create=true or similar.
    // Let's check if there's a "Crear Reserva" button on the dashboard.
    // Actually, the test starts at /client-dashboard.
    // Let's check if there's a button to create a new reservation.
    
    // If not, we might need to go back to dashboard and click "Crear Reserva"
    // But let's assume there's a button on /client-dashboard.
    
    const createBtn = page.locator('button:has-text("Crear Reserva")');
    if (await createBtn.count() > 0) {
      await createBtn.click();
    } else {
      // If no button, go back to dashboard and click "Crear Reserva"
      await page.click('a[href*="dashboard"]');
      await page.click('text=Crear Reserva');
    }
    
    await page.waitForURL('**/create-reservation');
    
    await page.fill('input[name="date"]', '2025-12-25');
    await page.selectOption('select[name="startTime"]', '19:00');
    await page.selectOption('select[name="endTime"]', '20:00');
    await page.fill('input[name="peopleCount"]', '4');
    
    // Select first available table
    const tableOption = page.locator('select[name="tableId"] option:not([value=""])').first();
    await tableOption.click();
    
    await page.click('button[type="submit"]');
    await page.waitForURL('**/client-dashboard');
    
    await expect(page.locator('text=2025-12-25')).toBeVisible();
  });

  test('2. Editar una reserva (MF-028)', async ({ page }) => {
    // Create a reservation first
    await page.click('a[href*="dashboard"]');
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/create-reservation');
    
    await page.fill('input[name="date"]', '2025-12-26');
    await page.selectOption('select[name="startTime"]', '18:00');
    await page.selectOption('select[name="endTime"]', '19:00');
    await page.fill('input[name="peopleCount"]', '2');
    const tableOption = page.locator('select[name="tableId"] option:not([value=""])').first();
    await tableOption.click();
    await page.click('button[type="submit"]');
    await page.waitForURL('**/client-dashboard');

    const row = page.locator('tr', { hasText: '2025-12-26' });
    await row.locator('button:has-text("Editar")').click();
    
    await expect(page.locator('input[name="date"]')).toHaveValue('2025-12-26');
    
    await page.fill('input[name="peopleCount"]', '3');
    await page.click('button[type="submit"]');
    
    await page.waitForURL('**/client-dashboard');
    await expect(row.locator('text=3')).toBeVisible();
  });

  test('3. Cancelar estados activos (MF-029)', async ({ page }) => {
    await page.click('a[href*="dashboard"]');
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/create-reservation');
    
    await page.fill('input[name="date"]', '2025-12-27');
    await page.selectOption('select[name="startTime"]', '20:00');
    await page.selectOption('select[name="endTime"]', '21:00');
    await page.fill('input[name="peopleCount"]', '2');
    const tableOption = page.locator('select[name="tableId"] option:not([value=""])').first();
    await tableOption.click();
    await page.click('button[type="submit"]');
    await page.waitForURL('**/client-dashboard');

    const row = page.locator('tr', { hasText: '2025-12-27' });
    await expect(row.locator('button:has-text("Cancelar")')).toBeVisible();
  });

  test('4. Confirmación propia (MF-038)', async ({ page }) => {
    await page.click('a[href*="dashboard"]');
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/create-reservation');
    
    await page.fill('input[name="date"]', '2025-12-28');
    await page.selectOption('select[name="startTime"]', '18:00');
    await page.selectOption('select[name="endTime"]', '19:00');
    await page.fill('input[name="peopleCount"]', '2');
    const tableOption = page.locator('select[name="tableId"] option:not([value=""])').first();
    await tableOption.click();
    await page.click('button[type="submit"]');
    await page.waitForURL('**/client-dashboard');

    const row = page.locator('tr', { hasText: '2025-12-28' });
    await row.locator('button:has-text("Cancelar")').click();

    const dialog = page.locator('dialog');
    await expect(dialog).toBeVisible();
    
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    await page.click('button:has-text("Volver")');
    await expect(row.locator('button:has-text("Cancelar")')).toBeVisible();
  });

  test('5. Resultado de la cancelación (MF-038)', async ({ page }) => {
    await page.click('a[href*="dashboard"]');
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/create-reservation');
    
    await page.fill('input[name="date"]', '2025-12-29');
    await page.selectOption('select[name="startTime"]', '18:00');
    await page.selectOption('select[name="endTime"]', '19:00');
    await page.fill('input[name="peopleCount"]', '2');
    const tableOption = page.locator('select[name="tableId"] option:not([value=""])').first();
    await tableOption.click();
    await page.click('button[type="submit"]');
    await page.waitForURL('**/client-dashboard');

    const row = page.locator('tr', { hasText: '2025-12-29' });
    await row.locator('button:has-text("Cancelar")').click();
    
    await page.locator('dialog button:has-text("Confirmar")').click();
    
    await page.waitForURL('**/client-dashboard');
    await expect(row.locator('text=cancelada')).toBeVisible();
    await expect(page.locator('text=Reserva cancelada con éxito')).toBeVisible();
  });

  test('6. Fallos al cancelar (MF-038, MF-127)', async ({ page }) => {
    await page.click('a[href*="dashboard"]');
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/create-reservation');
    
    await page.fill('input[name="date"]', '2025-12-30');
    await page.selectOption('select[name="startTime"]', '18:00');
    await page.selectOption('select[name="endTime"]', '19:00');
    await page.fill('input[name="peopleCount"]', '2');
    const tableOption = page.locator('select[name="tableId"] option:not([value=""])').first();
    await tableOption.click();
    await page.click('button[type="submit"]');
    await page.waitForURL('**/client-dashboard');

    await page.route('**/reservations/**', route => {
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Error interno del servidor' })
      });
    });

    const row = page.locator('tr', { hasText: '2025-12-30' });
    await row.locator('button:has-text("Cancelar")').click();
    await page.locator('dialog button:has-text("Confirmar")').click();

    await expect(page.locator('text=Error interno del servidor')).toBeVisible();
    await expect(row.locator('text=cancelada')).not.toBeVisible();
  });
});
