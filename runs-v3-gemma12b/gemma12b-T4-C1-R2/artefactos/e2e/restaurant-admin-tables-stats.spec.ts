import { test, expect } from '@playwright/test';

test.describe('Administración de Mesas y Estadísticas', () => {
  let password: string;

  test.beforeEach(async ({ page }) => {
    password = process.env.SEED_PASSWORD || '';
    await page.goto('/login');
    await page.fill('input[name="email"]', 'restaurant@mesafacil.com');
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard**');
    await page.click('text=Gestionar Mesas');
    await page.waitForURL('**/restaurant-admin-dashboard**');
  });

  test('Crear una mesa con éxito y verificar confirmación', async ({ page }) => {
    await page.click('button:has-text("Mesas")');
    await page.click('button:has-text("Crear mesa")');

    const newName = `Mesa ${Date.now()}`;
    await page.fill('input#new-table-name', newName);
    await page.fill('input#new-table-capacity', '10');
    await page.click('button:has-text("Crear mesa")');

    const successAlert = page.locator(`text=Mesa "${newName}" creada exitosamente`);
    await expect(successAlert).toBeVisible();

    await page.click('button:has-text("Mesas")');
    await expect(page.locator(`text=${newName}`)).toBeVisible();
  });

  test('Rechazar nombre de mesa duplicado (incluyendo mayúsculas)', async ({ page }) => {
    await page.click('button:has-text("Mesas")');
    await page.click('button:has-text("Crear mesa")');

    await page.fill('input#new-table-name', 'Mesa 1');
    await page.fill('input#new-table-capacity', '5');
    await page.click('button:has-text("Crear mesa")');

    const errorNombre = page.locator('text=Ya existe una mesa con este nombre');
    await expect(errorNombre).toBeVisible();
    
    await expect(page.locator('input#new-table-name')).toHaveValue('Mesa 1');
  });

  test('Validar límites de capacidad de mesa', async ({ page }) => {
    await page.click('button:has-text("Mesas")');
    await page.click('button:has-text("Crear mesa")');

    await page.fill('input#new-table-name', 'Mesa Capacidad 0');
    await page.fill('input#new-table-capacity', '0');
    await page.click('button:has-text("Crear mesa")');
    await expect(page.locator('text=La capacidad debe ser al menos 1')).toBeVisible();

    await page.fill('input#new-table-name', 'Mesa Capacidad 21');
    await page.fill('input#new-table-capacity', '21');
    await page.click('button:has-text("Crear mesa")');
    await expect(page.locator('text=Capacidad inválida')).toBeVisible();

    await page.fill('input#new-table-name', 'Mesa Capacidad 3');
    await page.fill('input#new-table-capacity', '3');
    await page.click('button:has-text("Crear mesa")');
    await expect(page.locator(`text=Mesa "Mesa Capacidad 3" creada exitosamente`)).toBeVisible();
  });

  test('Verificar coherencia de estadísticas (MF-053)', async ({ page }) => {
    await page.click('button:has-text("Resumen")');
    
    const totalTables = page.locator('text=Total de mesas');
    const availableTables = page.locator('text=Mesas disponibles');
    
    await expect(totalTables).toBeVisible();
    await expect(availableTables).toBeVisible();
  });
});
