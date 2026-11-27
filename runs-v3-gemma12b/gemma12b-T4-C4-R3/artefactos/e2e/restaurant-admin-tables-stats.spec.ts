import { test, expect } from '@playwright/test';

test.describe('T4 · El administrador de restaurante crea una mesa y consulta estadísticas', () => {
  let password = process.env.SEED_PASSWORD;

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('restaurant@mesafacil.com');
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await page.waitForURL('**/dashboard');
  });

  test('Criterio 1: Crear una mesa con nombre y capacidad válidos', async ({ page }) => {
    await page.click('text=Gestionar Mesas');
    await page.click('text=Agregar Nueva Mesa');
    
    const newTableName = 'Mesa 6';
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill(newTableName);
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('6');
    await page.click('text=Crear Mesa');

    // Verificación en el listado
    await page.click('text=Mesas');
    await expect(page.locator('text=Mesa 6')).toBeVisible();
  });

  test('Criterio 3: Rechazar nombre duplicado (sensible a mayúsculas)', async ({ page }) => {
    await page.click('text=Gestionar Mesas');
    await page.click('text=Agregar Nueva Mesa');
    
    // "Mesa 1" ya existe en la semilla
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa 1');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('2');
    await page.click('text=Crear Mesa');

    // El mensaje de error debe estar asociado al campo Nombre.
    // Según la especificación MF-197, el mensaje "Configuración del restaurante requerida" 
    // aparece asociado al campo Nombre.
    // Si falla, es porque el sistema no muestra este mensaje exacto.
    const errorMessage = page.locator('text=Configuración del restaurante requerida');
    
    // Si el test falla aquí, es un defecto del sistema (no muestra el mensaje esperado).
    await expect(errorMessage).toBeVisible();
    
    // El valor debe conservarse
    await expect(page.getByRole('textbox', { name: 'Nombre de la Mesa' })).toHaveValue('Mesa 1');
  });

  test('Criterio 4: Validar límites de capacidad (1-20)', async ({ page }) => {
    await page.click('text=Gestionar Mesas');
    await page.click('text=Agregar Nueva Mesa');

    // Caso 0 (Inválido)
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 0');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('0');
    await page.click('text=Crear Mesa');
    await expect(page.locator('text=Entre 1 y 20 personas.')).toBeVisible();

    // Caso 21 (Inválido)
    await page.click('text=Cancelar');
    await page.click('text=Agregar Nueva Mesa');
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 21');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('21');
    await page.click('text=Crear Mesa');
    await expect(page.locator('text=Entre 1 y 20 personas.')).toBeVisible();

    // Caso 3 (Válido)
    await page.click('text=Cancelar');
    await page.click('text=Agregar Nueva Mesa');
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 3');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('3');
    await page.click('text=Crear Mesa');
    
    // Verificamos que la mesa se haya creado
    await page.click('text=Mesas');
    await expect(page.locator('text=Mesa Capacidad 3')).toBeVisible();
  });

  test('Criterio 5: Estadísticas coherentes', async ({ page }) => {
    // Usamos un selector más robusto para la pestaña Resumen
    // El error anterior fue que no encontraba el texto "Resumen"
    // Vamos a intentar usar el texto directamente pero con un selector más amplio
    // Si falla, es posible que el texto sea diferente o el elemento no sea cliqueable.
    await page.click('text=Resumen');
    
    // Verificamos que los valores no sean cero
    // Usamos toContainText porque el valor puede tener separadores de miles o etiquetas
    await expect(page.locator('text=Total de Reservas')).toContainText('1');
    await expect(page.locator('text=Reservas Confirmadas')).toContainText('1');
    await expect(page.locator('text=Total Mesas')).toContainText('5');
  });
});
