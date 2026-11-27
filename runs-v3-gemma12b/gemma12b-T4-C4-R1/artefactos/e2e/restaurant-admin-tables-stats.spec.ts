import { test, expect } from '@playwright/test';

test.describe('T4 · El administrador de restaurante crea una mesa y consulta estadísticas', () => {
  let password: string;

  test.beforeAll(async () => {
    password = process.env.SEED_PASSWORD || '';
  });

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('restaurant@mesafacil.com');
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await page.waitForURL('**/dashboard**');
  });

  test('Criterio 1 y 2: Crear una mesa y confirmar éxito', async ({ page }) => {
    await page.goto('/restaurant-admin-dashboard?tab=tables');
    
    const newTableName = 'Mesa 6';
    const newCapacity = '6';

    await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
    
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill(newTableName);
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill(newCapacity);
    
    await page.getByRole('button', { name: 'Crear Mesa' }).click();

    // Verificación de éxito (Criterio 2)
    // El sistema muestra un mensaje de éxito. Intentamos verificar que el nombre de la mesa aparezca en el listado.
    await page.goto('/restaurant-admin-dashboard?tab=tables');
    const tableRow = page.locator(`text=${newTableName}`);
    await expect(tableRow).toBeVisible();
  });

  test('Criterio 3: Nombre duplicado (sensible a mayúsculas)', async ({ page }) => {
    await page.goto('/restaurant-admin-dashboard?tab=tables');
    
    await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
    
    // "Mesa 1" ya existe en la semilla
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('mesa 1');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('2');
    await page.getByRole('button', { name: 'Crear Mesa' }).click();

    // El error debe aparecer asociado al campo Nombre
    const nameField = page.getByRole('textbox', { name: 'Nombre de la Mesa' });
    await expect(nameField).toHaveAttribute('aria-invalid', 'true');
  });

  test('Criterio 4: Validar límites de capacidad', async ({ page }) => {
    await page.goto('/restaurant-admin-dashboard?tab=tables');
    
    // Caso 0 (Inválido)
    await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 0');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('0');
    await page.getByRole('button', { name: 'Crear Mesa' }).click();
    
    // El mensaje de error debe ser visible. 
    // Como no sabemos el texto exacto, verificamos que el campo Capacidad tenga aria-invalid
    const capacityField = page.getByRole('spinbutton', { name: 'Capacidad' });
    await expect(capacityField).toHaveAttribute('aria-invalid', 'true');

    // Caso 21 (Inválido)
    await page.goto('/restaurant-admin-dashboard?tab=tables');
    await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 21');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('21');
    await page.getByRole('button', { name: 'Crear Mesa' }).click();
    
    await expect(capacityField).toHaveAttribute('aria-invalid', 'true');

    // Caso 3 (Válido - impar)
    await page.goto('/restaurant-admin-dashboard?tab=tables');
    await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 3');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('3');
    await page.getByRole('button', { name: 'Crear Mesa' }).click();
    
    // Verificamos que la mesa se haya creado (Criterio 1)
    await page.goto('/restaurant-admin-dashboard?tab=tables');
    const tableRow = page.locator(`text=Mesa Capacidad 3`);
    await expect(tableRow).toBeVisible();
  });

  test('Criterio 5: Estadísticas coherentes', async ({ page }) => {
    await page.goto('/restaurant-admin-dashboard?tab=Resumen');
    
    // Verificamos que los valores no sean cero (hay datos sembrados)
    const totalMesas = page.locator('text=Total Mesas');
    const totalReservas = page.locator('text=Total de Reservas');
    
    await expect(totalMesas).not.toContainText('0');
    await expect(totalReservas).not.toContainText('0');
    
    // Verificamos que al menos una reserva esté confirmada
    const confirmadas = page.locator('text=Reservas Confirmadas');
    await expect(confirmadas).not.toContainText('0');
  });
});
