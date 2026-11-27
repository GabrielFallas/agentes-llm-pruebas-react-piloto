import { test, expect } from '@playwright/test';

test.describe('Ciclo de vida de reserva del cliente', () => {
  const password = process.env.SEED_PASSWORD;

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.fill('input#email', 'cliente@mesafacil.com');
    await page.fill('input#password', password);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard');
    await page.click('a[href="/client-dashboard"]');
    await page.waitForURL('**/client-dashboard');
  });

  test('1. Crear una reserva', async ({ page }) => {
    await page.click('button:has-text("Crear Reserva")');
    await page.waitForSelector('input#reservation-date');

    // Fecha: Mañana
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateStr = tomorrow.toISOString().split('T')[0];
    await page.fill('input#reservation-date', dateStr);

    // Personas: 2
    await page.selectOption('select#reservation-people-count', '2');

    // Hora de Inicio: 20:00
    await page.selectOption('select#reservation-start-time', '20:00');

    // Hora de Fin: 22:00
    await page.selectOption('select#reservation-end-time', '22:00');

    // Seleccionar una mesa (la primera disponible)
    // Usamos selectOption para evitar problemas de visibilidad de las opciones
    await page.selectOption('select#reservation-table', 'cmwsn9k8n0003qe2h6xag935g');

    await page.click('button[type="submit"]');
    
    // Verificar éxito
    await expect(page.locator('text=Reserva creada exitosamente')).toBeVisible();
    await page.click('button:has-text("Cerrar")');
    
    // Verificar que aparece en la lista
    await expect(page.locator('text=20:00')).toBeVisible();
  });

  test('2. Editar una reserva', async ({ page }) => {
    // Primero creamos una para editarla
    await page.click('button:has-text("Crear Reserva")');
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateStr = tomorrow.toISOString().split('T')[0];
    await page.fill('input#reservation-date', dateStr);
    await page.selectOption('select#reservation-people-count', '2');
    await page.selectOption('select#reservation-start-time', '20:00');
    await page.selectOption('select#reservation-end-time', '22:00');
    await page.selectOption('select#reservation-table', 'cmwsn9k8n0003qe2h6xag935g');
    await page.click('button[type="submit"]');
    await expect(page.locator('text=Reserva creada exitosamente')).toBeVisible();
    await page.click('button:has-text("Cerrar")');

    // Ahora editamos
    // Buscamos el botón editar en la fila que contiene "20:00"
    const row = page.locator('tr', { hasText: '20:00' });
    await row.locator('button:has-text("Editar")').click();
    
    await page.fill('input#reservation-date', dateStr);
    await page.selectOption('select#reservation-people-count', '4');
    await page.click('button[type="submit"]');
    
    await expect(page.locator('text=Reserva actualizada exitosamente')).toBeVisible();
    await page.click('button:has-text("Cerrar")');
  });

  test('3. Cancelar una reserva', async ({ page }) => {
    // Crear una reserva
    await page.click('button:has-text("Crear Reserva")');
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateStr = tomorrow.toISOString().split('T')[0];
    await page.fill('input#reservation-date', dateStr);
    await page.selectOption('select#reservation-people-count', '2');
    await page.selectOption('select#reservation-start-time', '20:00');
    await page.selectOption('select#reservation-end-time', '22:00');
    await page.selectOption('select#reservation-table', 'cmwsn9k8n0003qe2h6xag935g');
    await page.click('button[type="submit"]');
    await expect(page.locator('text=Reserva creada exitosamente')).toBeVisible();
    await page.click('button:has-text("Cerrar")');

    // Cancelar
    const row = page.locator('tr', { hasText: '20:00' });
    await row.locator('button:has-text("Cancelar")').click();
    // El mensaje incluye el nombre de la mesa, que es dinámico. 
    // Usamos un regex para validar que contiene "cancelada exitosamente"
    await expect(page.locator('text=.*cancelada exitosamente')).toBeVisible();
    await page.click('button:has-text("Cerrar")');

    // Verificar que ya no está en la lista
    await expect(row).not.toBeVisible();
  });
});
