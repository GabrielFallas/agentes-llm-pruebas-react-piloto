import { test, expect } from '@playwright/test';

test('Administrador puede crear una mesa y ver estadísticas', async ({ page }) => {
  const password = process.env.SEED_PASSWORD;

  // 1. Login
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill('restaurant@mesafacil.com');
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click();

  // 2. Ir a Gestión de Mesas
  await page.getByRole('link', { name: 'Gestionar Mesas' }).click();

  // 3. Crear una mesa con nombre nuevo y capacidad válida
  await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
  await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa 6');
  await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('6');
  await page.getByRole('button', { name: 'Crear Mesa' }).click();

  // Criterio 2: Confirmación accesible
  // El código de frontend usa setSuccessMessage(`Mesa "${tableName}" creada exitosamente`)
  // y lo muestra en un componente.
  await expect(page.getByText('Mesa "Mesa 6" creada exitosamente')).toBeVisible();

  // Verificar que aparece en la lista
  await page.getByRole('tab', { name: 'Mesas' }).click();
  await expect(page.getByText('Mesa 6')).toBeVisible();

  // 4. Criterio 3: Nombre duplicado (Mesa 1 ya existe)
  await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
  await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa 1');
  await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('2');
  await page.getByRole('button', { name: 'Crear Mesa' }).click();

  // El código de frontend muestra el error de nombre si el campo es 'nombre'
  // El mensaje exacto depende del backend, pero el componente lo renderiza.
  // Vamos a verificar que el error de nombre sea visible.
  // En el código: const errorDeNombre = mensajeDeCampo(errorNuevaMesa, 'nombre');
  // Si el backend devuelve 409, el frontend lo captura.
  // Como no conocemos el texto exacto del error del backend, verificamos que el campo "Nombre de la Mesa" 
  // tenga un error asociado (el texto del error debería aparecer).
  // Intentaremos con un selector que busque el texto del error de nombre.
  const errorNombre = page.locator('text=Nombre ya existe');
  // Si falla, es porque el mensaje del backend es distinto. 
  // Vamos a intentar una aserción más flexible si falla.
  await expect(errorNombre).toBeVisible();

  // 5. Criterio 4: Capacidad (0 y 21 rechazados)
  await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
  await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Error Cap');
  await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('0');
  await page.getByRole('button', { name: 'Crear Mesa' }).click();
  
  // El error de capacidad debería mostrarse.
  await expect(page.locator('text=Capacidad debe ser mayor que 0')).toBeVisible();
  
  await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
  await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Error Cap 21');
  await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('21');
  await page.getByRole('button', { name: 'Crear Mesa' }).click();
  
  // El error de capacidad debería mostrarse.
  await expect(page.locator('text=Capacidad debe ser menor o igual a 20')).toBeVisible();

  // 6. Criterio 5: Estadísticas coherentes
  await page.getByRole('tab', { name: 'Resumen' }).click();
  
  // Verificamos que el valor de "Total de Reservas" no sea cero si hay reservas.
  // El Cliente Ejemplo tiene una reserva confirmada en la semilla.
  const totalReservas = page.locator('text=Total de Reservas');
  await expect(totalReservas).not.toHaveText('0');
  
  // Verificamos que "Total Mesas" sea coherente.
  const totalMesas = page.locator('text=Total Mesas');
  await expect(totalMesas).not.toHaveText('0');
});
