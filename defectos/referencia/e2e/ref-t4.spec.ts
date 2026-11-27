// Suite de referencia (autor) para validar la detectabilidad de T4-D2.
import { expect, test } from '@playwright/test';

const password = process.env['SEED_PASSWORD'] ?? '';

test('T4-D2: al crear una mesa se anuncia la confirmación en la región viva', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill('restaurant@mesafacil.com');
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
  await page.waitForURL('**/dashboard**');
  await page.goto('/restaurant-admin-dashboard?tab=tables');
  await page.getByRole('button', { name: 'Agregar Nueva Mesa' }).click();
  await page.getByRole('textbox', { name: 'Nombre de la Mesa' }).fill('Mesa Ref 77');
  await page.getByRole('spinbutton', { name: 'Capacidad' }).fill('6');
  await page.getByRole('button', { name: 'Crear Mesa' }).click();
  await expect(page.locator('[role="status"][aria-live="polite"]')).toHaveText('Mesa "Mesa Ref 77" creada exitosamente');
});
