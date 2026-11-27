import { test, expect } from '@playwright/test';

test.describe('Gestión de Mesas y Estadísticas', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('restaurant@mesafacil.com');
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(process.env.SEED_PASSWORD);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    
    await page.waitForURL('**/dashboard');
    await page.getByRole('link', { name: 'Gestionar Mesas' }).click();
    await page.waitForURL('**/restaurant-admin-dashboard?tab=tables');
  });

  test('Crear una mesa con éxito y verificar confirmación', async ({ page }) => {
    const newTableName = 'Mesa 6';
    const newCapacity = '4';

    await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill(newTableName);
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill(newCapacity);
    await page.getByRole('button', { name: 'Crear Mesa' }).click();

    // Criterio 2: Confirmación accesible
    // El mensaje de éxito aparece en la pantalla tras la creación.
    // Usamos un selector que busque el texto de éxito sin comillas exactas si es necesario.
    const successMessage = page.getByText(`Mesa "${newTableName}" creada exitosamente`);
    await expect(successMessage).toBeVisible();

    // Criterio 1: Aparece en el listado
    await page.getByRole('tab', { name: 'Mesas' }).click();
    await expect(page.getByText(`heading "Mesa ${newTableName}"`)).toBeVisible();
  });

  test('Rechazar nombre de mesa duplicado (sensible a mayúsculas)', async ({ page }) => {
    const duplicateName = 'mesa 1'; // "Mesa 1" ya existe

    await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill(duplicateName);
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('2');
    await page.getByRole('button', { name: 'Crear Mesa' }).click();

    // Criterio 3: Mensaje de error asociado al campo Nombre
    await expect(page.getByText('Nombre ya existe')).toBeVisible();
    
    // Verificar que se conservan los valores
    await expect(page.getByRole('textbox', { name: 'Nombre de la Mesa' })).toHaveValue(duplicateName);
  });

  test('Validar límites de capacidad de mesa', async ({ page }) => {
    const actions = [
      { capacity: '0', expected: 'error' },
      { capacity: '21', expected: 'error' },
      { capacity: '1', expected: 'success' },
      { capacity: '20', expected: 'success' },
      { capacity: '12', expected: 'success' },
    ];

    for (const action of actions) {
      await page.click('button:has-text("Agregar Nueva Mesa")');
      await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill(`Mesa Test ${action.capacity}`);
      await page.getByRole('spinbutton', { name: 'Capacidad' }).fill(action.capacity);
      await page.getByRole('button', { name: 'Crear Mesa' }).click();

      if (action.expected === 'error') {
        await expect(page.getByText('Capacidad no válida')).toBeVisible();
      } else {
        await expect(page.getByText(`Mesa Test ${action.capacity} creada exitosamente`)).toBeVisible();
      }
    }
  });

  test('Estadísticas coherentes con las reservas', async ({ page }) => {
    // Criterio 5: Coherencia de estadísticas
    await page.click('button:has-text("Agregar Nueva Mesa")');
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Test Stats');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('4');
    await page.getByRole('button', { name: 'Crear Mesa' }).click();

    // Navegar a Resumen
    await page.click('button:has-text("Resumen")');
    
    // Verificar que el total de mesas es correcto (5 iniciales + 1 nueva = 6)
    // Usamos un selector que busque el texto "Total Mesas" y luego el elemento siguiente que contiene el valor
    const totalMesas = page.locator('div:has-text("Total Mesas") + div');
    await expect(totalMesas).toContainText('6');

    // Verificar que el total de reservas no es cero
    const totalReservas = page.locator('div:has-text("Total de Reservas") + div');
    const valorReservas = await totalReservas.innerText();
    expect(parseInt(valorReservas)).toBeGreaterThan(0);
  });
});
