import { test, expect } from '@playwright/test';

test('Ciclo de vida de reserva del cliente', async ({ page }) => {
  const password = process.env.SEED_PASSWORD;
  
  // 1. Login
  await page.goto('/login');
  await page.fill('input#email', 'cliente@mesafacil.com');
  await page.fill('input#password', password);
  await page.click('button[type="submit"]');
  
  // Wait for dashboard to load.
  await page.waitForURL('**/dashboard');
  await expect(page.locator('text=Mis Reservas')).toBeVisible();

  // 2. Crear reserva
  // The dashboard has a "Crear Reserva" button that sets the 'create' flag.
  await page.click('button:has-text("Crear Reserva")');
  
  // Wait for the form to be visible
  await page.waitForSelector('input#reservation-date');
  
  // Fill the form
  await page.fill('input#reservation-date', '2026-12-25');
  await page.fill('input#reservation-start-time', '20:00');
  await page.fill('input#reservation-end-time', '21:00');
  await page.selectOption('input#reservation-people-count', '4');
  await page.fill('textarea#reservation-notes', 'Cumpleaños');
  
  // Select a table.
  await page.waitForSelector('select#reservation-table');
  // We need to select a valid table. Let's assume '1' is available.
  await page.selectOption('select#reservation-table', '1');
  
  await page.click('button[type="submit"]');
  
  // Wait for success message and navigation back to dashboard
  await page.waitForSelector('text=Reserva creada exitosamente');
  await page.waitForURL('**/dashboard');

  // 3. Editar reserva
  // Find the reservation in the list and click "Editar"
  const reservationRow = page.locator('tr', { hasText: '2026-12-25' });
  await reservationRow.scrollIntoViewIfNeeded();
  
  // Click the Edit button in that row
  const editButton = page.locator('button:has-text("Editar")').filter({ hasText: '2026-12-25' });
  await editButton.click();

  // Verify form is preloaded
  await expect(page.locator('select#reservation-people-count')).toHaveValue('4');
  
  // Change people and save
  await page.selectOption('select#reservation-people-count', '6');
  await page.click('button[type="submit"]');
  
  await page.waitForURL('**/dashboard');
  await expect(page.locator('select#reservation-people-count')).toHaveValue('6');

  // 4. Cancelar reserva
  // Find the reservation and click "Cancelar"
  const cancelButton = page.locator('button:has-text("Cancelar")').filter({ hasText: '2026-12-25' });
  await cancelButton.click();
  
  // Confirmation dialog
  const dialog = page.locator('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('¿Estás seguro de que quieres cancelar esta reserva?');
  
  // Close dialog with Escape
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();

  // Try again and confirm
  await cancelButton.click();
  await expect(dialog).toBeVisible();
  await page.click('button:has-text("Confirmar")');
  
  // Success message
  await expect(page.locator('text=Reserva cancelada con éxito')).toBeVisible();
  await page.waitForURL('**/dashboard');
  
  // Final check: status is "Cancelada"
  await expect(reservationRow).toContainText('Cancelada');
});
