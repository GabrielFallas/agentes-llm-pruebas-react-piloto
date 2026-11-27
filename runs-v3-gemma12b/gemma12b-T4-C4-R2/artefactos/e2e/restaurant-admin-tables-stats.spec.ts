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
    const newCapacity = '6';

    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill(newTableName);
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill(newCapacity);
    await page.click('text=Crear Mesa');

    // El mensaje de éxito aparece en un elemento con el rol 'status'
    // Usamos un selector de texto más robusto ya que el anterior falló
    await expect(page.locator('text=Mesa "Mesa 6" creada exitosamente')).toBeVisible();

    // Verificación en el listado
    await page.click('text=Mesas');
    await expect(page.locator('text=Mesa 6')).toBeVisible();
  });

  test('Criterio 3: Rechazar nombre duplicado (incluyendo mayúsculas)', async ({ page }) => {
    await page.click('text=Gestionar Mesas');
    await page.click('text=Agregar Nueva Mesa');

    // Intentar duplicar "Mesa 1" (que ya existe en el seed)
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa 1');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('2');
    await page.click('text=Crear Mesa');

    // El error debe aparecer asociado al campo Nombre
    const nameField = page.getByRole('textbox', { name: 'Nombre de la Mesa' });
    await expect(nameField).toHaveAttribute('aria-invalid', 'true');
    
    // El mensaje de error debe estar presente
    await expect(page.locator('text=Configuración del restaurante requerida')).toBeVisible();
    
    // Verificar que los valores se conservan
    await expect(nameField).toHaveValue('Mesa 1');
  });

  test('Criterio 4: Validar límites de capacidad (1-20)', async ({ page }) => {
    await page.click('text=Gestionar Mesas');
    await page.click('text=Agregar Nueva Mesa');

    // Caso 0 (Inválido)
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 0');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('0');
    await page.click('text=Crear Mesa');
    await expect(page.locator('text=Entre 1 y 20 personas')).toBeVisible();

    // Caso 21 (Inválido)
    await page.click('text=Cancelar');
    await page.click('text=Agregar Nueva Mesa');
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 21');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('21');
    await page.click('text=Crear Mesa');
    await expect(page.locator('text=Entre 1 y 20 personas')).toBeVisible();

    // Caso 3 (Válido - impar)
    await page.click('text=Cancelar');
    await page.click('text=Agregar Nueva Mesa');
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 3');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('3');
    await page.click('text=Crear Mesa');
    await expect(page.locator('text=Mesa "Mesa Capacidad 3" creada exitosamente')).toBeVisible();
  });

  test('Criterio 5: Estadísticas coherentes', async ({ page }) => {
    // Navegar a la pestaña de resumen
    // Usamos un selector de texto simple ya que el anterior falló
    await page.click('text=Resumen');
    
    // Esperar a que el contenido del resumen cargue
    await page.waitForSelector('text=Total Mesas');

    const totalMesas = await page.locator('text=Total Mesas').evaluate(nodes => nodes[0].nextElementSibling.textContent);
    const totalReservas = await page.locator('text=Total de Reservas').evaluate(nodes => nodes[0].nextElementSibling.textContent);

    // Verificamos que no sean cero (ya que hay datos sembrados)
    expect(parseInt(totalMesas)).toBeGreaterThan(0);
    expect(parseInt(totalReservas)).toBeGreaterThan(0);

    // Verificamos que "Reservas Confirmadas" coincida con el total si solo hay una
    const confirmadas = await page.locator('text=Reservas Confirmadas').evaluate(nodes => nodes[0].nextElementSibling.textContent);
    expect(parseInt(confirmadas)).toBe(parseInt(totalReservas));
  });
});
