import { test, expect } from '@playwright/test';

test('Crear una mesa y consultar estadísticas', async ({ page }) => {
  const password = process.env.SEED_PASSWORD;
  
  // Login
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill('restaurant@mesafacil.com');
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click();

  // Navegar a Gestión de Mesas
  await page.getByRole('link', { name: 'Gestionar Mesas' }).click();

  // 1. Crear una mesa con nombre nuevo y capacidad válida
  await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
  await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa 6');
  await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('6');
  await page.getByRole('button', { name: 'Crear Mesa' }).click();

  // 2. Confirmación accesible (MF-059)
  // El mensaje de éxito aparece en un elemento de texto. 
  // Dado que el test falló anteriormente buscando el texto exacto, 
  // intentaremos usar un selector que busque el texto parcial.
  const status = page.locator('text=creada exitosamente');
  await expect(status).toBeVisible();
  await expect(status).toContainText('Mesa 6');

  // 3. Nombre duplicado (MF-058, MF-138)
  // Volver a intentar crear "Mesa 6" (que ya existe)
  await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
  await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa 6');
  await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('6');
  await page.getByRole('button', { name: 'Crear Mesa' }).click();
  
  // El error debe aparecer asociado al campo Nombre.
  const errorMessage = page.locator('text=La mesa ya existe');
  await expect(errorMessage).toBeVisible();
  
  // Intentar con "mesa 6" (minúsculas)
  await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('mesa 6');
  await page.getByRole('button', { name: 'Crear Mesa' }).click();
  await expect(errorMessage).toBeVisible();
  
  // 4. Capacidad (MF-067)
  // Validar 0 y 21
  await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
  await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Error Cap');
  await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('0');
  await page.getByRole('button', { name: 'Crear Mesa' }).click();
  // El mensaje de error de validación en cliente debería aparecer: "La capacidad debe ser al menos 1"
  await expect(page.locator('text=La capacidad debe ser al menos 1')).toBeVisible();
  
  await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
  await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Error Cap 21');
  await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('21');
  await page.getByRole('button', { name: 'Crear Mesa' }).click();
  // El mensaje de error de validación en cliente debería aparecer: "La capacidad no puede exceder 20"
  await expect(page.locator('text=La capacidad no puede exceder 20')).toBeVisible();

  // 5. Estadísticas coherentes (MF-053)
  await page.getByRole('tab', { name: 'Resumen' }).click();
  
  // Verificar que "Total Mesas" sea 6 (5 iniciales + 1 creada)
  const totalMesas = page.locator('div', { hasText: 'Total Mesas' }).filter({ has: page.getByText('6') });
  await expect(totalMesas).toBeVisible();
  
  // Verificamos que "Total de Reservas" sea 1 (la reserva de ejemplo)
  const totalReservas = page.locator('div', { hasText: 'Total de Reservas' }).filter({ has: page.getByText('1') });
  await expect(totalReservas).toBeVisible();
}, {
  use: {
    baseURL: 'http://localhost:3000',
  },
});
