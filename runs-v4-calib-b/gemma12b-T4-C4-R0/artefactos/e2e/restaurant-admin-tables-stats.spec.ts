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

  test('Criterio 1 y 2: Crear una mesa y confirmar éxito', async ({ page }) => {
    await page.getByRole('link', { name: 'Gestionar Mesas' }).click();
    await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();

    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa 6');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('6');
    await page.getByRole('textbox', { name: 'Descripción' }).fill('Mesa de terraza');
    await page.getByRole('button', { name: 'Crear Mesa' }).click();

    // Criterio 2: Confirmación accesible
    // Usamos un selector de texto más flexible ya que el mensaje exacto puede variar
    const status = page.locator('text=Mesa "Mesa 6" creada exitosamente');
    await expect(status).toBeVisible();

    // Criterio 1: Aparece en el listado
    await expect(page.getByRole('heading', { name: 'Mesa 6' })).toBeVisible();
  });

  test('Criterio 3: Nombre duplicado se rechaza y conserva valores', async ({ page }) => {
    await page.getByRole('link', { name: 'Gestionar Mesas' }).click();
    await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();

    // Intentar crear "Mesa 1" (que ya existe)
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa 1');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('10');
    await page.getByRole('button', { name: 'Crear Mesa' }).click();

    // El mensaje de error debe estar asociado al campo Nombre
    const error = page.locator('text=El nombre de la mesa ya existe');
    await expect(error).toBeVisible();
    
    // Verificar que se conservan los valores
    await expect(page.getByRole('textbox', { name: 'Nombre de la Mesa' })).toHaveValue('Mesa 1');
    await expect(page.getByRole('spinbutton', { name: 'Capacidad' })).toHaveValue('10');
  });

  test('Criterio 4: Validación de capacidad (1-20)', async ({ page }) => {
    await page.getByRole('link', { name: 'Gestionar Mesas' }).click();
    await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();

    // Caso 0 (Inválido)
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 0');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('0');
    await page.getByRole('button', { name: 'Crear Mesa' }).click();
    await expect(page.locator('text=La capacidad debe estar entre 1 y 20')).toBeVisible();

    // Caso 21 (Inválido)
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 21');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('21');
    await page.getByRole('button', { name: 'Crear Mesa' }).click();
    await expect(page.locator('text=La capacidad debe estar entre 1 y 20')).toBeVisible();

    // Caso 3 (Válido)
    await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Capacidad 3');
    await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('3');
    await page.getByRole('button', { name: 'Crear Mesa' }).click();
    await expect(page.locator('text=Mesa "Mesa Capacidad 3" creada exitosamente')).toBeVisible();
  });

  test('Criterio 5: Estadísticas coherentes', async ({ page }) => {
    // El flujo de "Crear Reserva" en el dashboard redirige a /client-dashboard?create=true
    // Como estamos logueados como admin, el botón "Crear Reserva" nos lleva allí.
    await page.getByRole('link', { name: 'Crear Reserva' }).click();
    
    // En /client-dashboard?create=true, llenamos los datos
    // Usamos selectOption para Mesa 1
    await page.getByRole('textbox', { name: 'Nombre' }).fill('Juan Perez');
    await page.getByRole('textbox', { name: 'Email' }).fill('juan@example.com');
    await page.getByRole('textbox', { name: 'Teléfono' }).fill('123456789');
    await page.getByRole('textbox', { name: 'Fecha' }).fill('2025-12-31');
    await page.getByRole('textbox', { name: 'Hora' }).fill('20:00');
    await page.getByRole('textbox', { name: 'Número de personas' }).fill('2');
    
    // Usamos selectOption para Mesa 1
    await page.getByRole('combobox', { name: 'Mesa' }).selectOption('Mesa 1');
    await page.getByRole('button', { name: 'Confirmar Reserva' }).click();

    // Volvemos al dashboard y revisamos el resumen
    await page.goto('/restaurant-admin-dashboard');
    await page.getByRole('tab', { name: 'Resumen' }).click();

    // Verificamos que el total de reservas sea al menos 1
    // Usamos un selector que busque el valor debajo del heading "Total de Reservas"
    const totalReservasValue = page.locator('xpath=//div[text()="Total de Reservas"]/following-sibling::div');
    await expect(totalReservasValue).toHaveText('1');
  });
});
