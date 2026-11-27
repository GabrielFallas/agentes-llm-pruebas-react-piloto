import { test, expect } from '@playwright/test';

test.describe('Administrador de Restaurante - Gestión de Mesas y Estadísticas', () => {
  let password = process.env.SEED_PASSWORD;

  test.beforeEach(async ({ page }) => {
    // Login como administrador
    await page.goto('/login');
    await page.fill('input[name="email"]', 'restaurant@mesafacil.com');
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');
    
    // Esperar a que cargue el dashboard
    await page.waitForURL(/\/restaurant-admin-dashboard/, { timeout: 15000 });
  });

  test('Criterio 1 y 2: Crear una mesa y confirmar éxito', async ({ page }) => {
    await page.click('text=Mesas');
    await page.click('button:has-text("Crear mesa")');

    const newTableName = `Mesa ${Date.now()}`;
    await page.fill('input#new-table-name', newTableName);
    await page.fill('input#new-table-capacity', '5');
    await page.click('button:has-text("Crear mesa")');

    // Criterio 2: Confirmación accesible (MF-059)
    const successAlert = page.locator('.alert-success, [role="alert"]');
    await expect(successAlert).toBeVisible();
    await expect(successAlert).toContainText(`Mesa "${newTableName}" creada exitosamente`);

    // Criterio 1: Aparece en el listado
    await page.click('button:has-text("Volver al panel")');
    await page.click('text=Mesas');
    await expect(page.locator('table')).toContainText(newTableName);
  });

  test('Criterio 3: Nombre duplicado (mayúsculas/minúsculas)', async ({ page }) => {
    await page.click('text=Mesas');
    await page.click('button:has-text("Crear mesa")');

    // "Mesa 1" ya existe por la semilla
    await page.fill('input#new-table-name', 'mesa 1'); // Diferente en minúsculas
    await page.fill('input#new-table-capacity', '2');
    await page.click('button:has-text("Crear mesa")');

    // El mensaje debe estar asociado al campo Nombre, no en un alert
    await expect(page.locator('text=Nombre de mesa ya existe')).toBeVisible();
    
    // Verificar que se conservan los valores
    await expect(page.locator('input#new-table-name')).toHaveValue('mesa 1');
  });

  test('Criterio 4: Validación de capacidad (1-20)', async ({ page }) => {
    await page.click('text=Mesas');
    await page.click('button:has-text("Crear mesa")');

    // Caso 0 (Rechazado)
    await page.fill('input#new-table-name', 'Mesa Capacidad 0');
    await page.fill('input#new-table-capacity', '0');
    await page.click('button:has-text("Crear mesa")');
    await expect(page.locator('text=La capacidad debe ser al menos 1')).toBeVisible();

    // Caso 21 (Rechazado)
    await page.fill('input#new-table-name', 'Mesa Capacidad 21');
    await page.fill('input#new-table-capacity', '21');
    await page.click('button:has-text("Crear mesa")');
    // El límite máximo puede variar según el restaurante, pero el criterio dice 20.
    await expect(page.locator('text=La capacidad no puede exceder')).toBeVisible();

    // Caso 3 (Aceptado)
    await page.fill('input#new-table-name', 'Mesa Capacidad 3');
    await page.fill('input#new-table-capacity', '3');
    await page.click('button:has-text("Crear mesa")');
    await expect(page.locator('.alert-success')).toBeVisible();
  });

  test('Criterio 5: Estadísticas coherentes', async ({ page }) => {
    await page.click('text=Resumen');
    
    // El criterio dice: "no aparecen en cero cuando hay reservas"
    // Como la semilla tiene datos, no deberían estar en 0.
    // Buscamos los valores en los cards de estadísticas.
    // El componente usa `tableStats` y `reservationStats`.
    
    // Buscamos por el texto que contiene el valor, ya que los selectores de clase pueden variar.
    // El componente usa CardTitle para "Total de mesas" y "Total de reservas".
    const totalReservas = page.locator('div:has-text("Total de reservas") + div');
    await expect(totalReservas).not.toHaveText('0');

    const totalMesas = page.locator('div:has-text("Total de mesas") + div');
    await expect(totalMesas).not.toHaveText('0');
  });
});
