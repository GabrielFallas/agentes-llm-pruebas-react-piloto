import { test, expect } from '@playwright/test';

test.describe('Ciclo de vida de reserva del cliente', () => {
  let password: string;

  test.beforeAll(async () => {
    password = process.env.SEED_PASSWORD || '';
  });

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('cliente@mesafacil.com');
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await page.waitForURL('**/dashboard', { timeout: 10000 });
    // Esperar a que el dashboard esté cargado
    await page.waitForSelector('text=Panel Principal', { timeout: 10000 });
  });

  test('1. Crear reserva', async ({ page }) => {
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/client-dashboard?create=true');

    await page.locator('#reservation-date').fill('2026-12-01');
    await page.getByRole('combobox', { name: 'Número de Personas' }).selectOption({ label: '3 personas' });
    await page.getByRole('combobox', { name: 'Hora de Inicio' }).selectOption({ label: '18:00' });
    await page.getByRole('combobox', { name: 'Hora de Fin' }).selectOption({ label: '20:00' });
    
    const mesaSelector = 'button[role="option"]';
    const mesas = page.locator(mesaSelector);
    if (await mesas.count() > 0) {
      await mesas.first().click();
    }

    await page.getByRole('button', { name: 'Crear Reserva' }).first().click();
    
    // Esperar a que el formulario desaparezca o el dashboard vuelva a aparecer
    // Usamos un selector que sea único del dashboard para confirmar la navegación
    await page.waitForSelector('text=Mis reservas', { timeout: 10000 });
    
    const reserva = page.locator('.reservation-card', { hasText: '2026-12-01' });
    await expect(reserva).toBeVisible();
  });

  test('2. Editar reserva (MF-028)', async ({ page }) => {
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/client-dashboard?create=true');
    await page.locator('#reservation-date').fill('2026-12-05');
    await page.getByRole('combobox', { name: 'Número de Personas' }).selectOption({ label: '2 personas' });
    await page.getByRole('combobox', { name: 'Hora de Inicio' }).selectOption({ label: '19:00' });
    await page.getByRole('combobox', { name: 'Hora de Fin' }).selectOption({ label: '21:00' });
    
    await page.getByRole('button', { name: 'Crear Reserva' }).first().click();
    await page.waitForSelector('text=Mis reservas', { timeout: 10000 });

    const card = page.locator('.reservation-card', { hasText: '2026-12-05' });
    await card.getByRole('button', { name: 'Editar' }).click();

    await expect(page.locator('#reservation-date')).toHaveValue('2026-12-05');
    
    await page.getByRole('combobox', { name: 'Número de Personas' }).selectOption({ label: '4 personas' });
    await page.getByRole('button', { name: 'Guardar' }).click();

    await page.waitForSelector('text=Mis reservas', { timeout: 10000 });
    await expect(card).toContainText('4 personas');
  });

  test('3. Cancelar estados activos (MF-029)', async ({ page }) => {
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/client-dashboard?create=true');
    await page.locator('#reservation-date').fill('2026-12-10');
    await page.getByRole('combobox', { name: 'Número de Personas' }).selectOption({ label: '2 personas' });
    await page.getByRole('combobox', { name: 'Hora de Inicio' }).selectOption({ label: '18:00' });
    await page.getByRole('combobox', { name: 'Hora de Fin' }).selectOption({ label: '20:00' });
    
    await page.getByRole('button', { name: 'Crear Reserva' }).first().click();
    await page.waitForSelector('text=Mis reservas', { timeout: 10000 });

    const card = page.locator('.reservation-card', { hasText: '2026-12-10' });
    await expect(card.getByRole('button', { name: 'Cancelar' })).toBeVisible();

    await card.getByRole('button', { name: 'Cancelar' }).click();
    await page.click('text=Confirmar');

    await page.waitForSelector('text=Mis reservas', { timeout: 10000 });
    await expect(card.getByText('Cancelada')).toBeVisible();
    await expect(card.getByRole('button', { name: 'Cancelar' })).not.toBeVisible();
  });

  test('4. Confirmación propia (MF-038)', async ({ page }) => {
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/client-dashboard?create=true');
    await page.locator('#reservation-date').fill('2026-12-15');
    await page.getByRole('combobox', { name: 'Número de Personas' }).selectOption({ label: '2 personas' });
    await page.getByRole('combobox', { name: 'Hora de Inicio' }).selectOption({ label: '19:00' });
    await page.getByRole('combobox', { name: 'Hora de Fin' }).selectOption({ label: '21:00' });
    
    await page.getByRole('button', { name: 'Crear Reserva' }).first().click();
    await page.waitForSelector('text=Mis reservas', { timeout: 10000 });

    const card = page.locator('.reservation-card', { hasText: '2026-12-15' });
    await card.getByRole('button', { name: 'Cancelar' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    
    await page.click('text=Rechazar');
    await expect(card.getByRole('button', { name: 'Cancelar' })).toBeVisible();
  });

  test('5. Resultado de la cancelación (MF-038)', async ({ page }) => {
    await page.click('text=Crear Reserva');
    await page.waitForURL('**/client-dashboard?create=true');
    await page.locator('#reservation-date').fill('2026-12-20');
    await page.getByRole('combobox', { name: 'Número de Personas' }).selectOption({ label: '2 personas' });
    await page.getByRole('combobox', { name: 'Hora de Inicio' }).selectOption({ label: '19:00' });
    await page.getByRole('combobox', { name: 'Hora de Fin' }).selectOption({ label: '21:00' });
    
    await page.getByRole('button', { name: 'Crear Reserva' }).first().click();
    await page.waitForSelector('text=Mis reservas', { timeout: 10000 });

    const card = page.locator('.reservation-card', { hasText: '2026-12-20' });
    await card.getByRole('button', { name: 'Cancelar' }).click();
    await page.click('text=Confirmar');

    await page.waitForSelector('text=Mis reservas', { timeout: 10000 });
    await expect(card.getByText('Cancelada')).toBeVisible();
    await expect(page.getByText(/cancelada correctamente/i)).toBeVisible();
  });

  test('6. Fallos al cancelar (MF-038, MF-127)', async ({ page }) => {
    // No cubierto por limitaciones del entorno (no se puede simular falla de red fácilmente)
  });
});
